/**
 * LLM providers (KEEP 5): any Anthropic-style or OpenAI-style API, including
 * Z.ai's coding plan (GLM models). The student pastes their own base URL,
 * model and key in Settings; the key lives in local extension storage only.
 * Calls run from the background service worker, never from a page.
 *
 * Results are requested through TOOL CALLING (function calling), which
 * current models follow more reliably than "reply with JSON". The plain-JSON
 * path remains as a fallback for models or gateways without tool support.
 * The requests themselves live in src/llm/call.ts.
 */
import type { LlmConfig } from '@/core/schemas';

export interface ProviderPreset {
  label: string;
  provider: LlmProvider;
  baseUrl: string;
  model: string;
}

export type LlmProvider = 'anthropic' | 'openai';

/** Suggestions only; every field stays editable. */
export const PRESETS: ProviderPreset[] = [
  { label: 'Z.ai coding plan (Anthropic-style)', provider: 'anthropic', baseUrl: 'https://api.z.ai/api/anthropic', model: 'glm-4.6' },
  { label: 'Z.ai coding plan (OpenAI-style)', provider: 'openai', baseUrl: 'https://api.z.ai/api/coding/paas/v4', model: 'glm-4.6' },
  { label: 'Anthropic', provider: 'anthropic', baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-4-5' },
  { label: 'OpenAI', provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
];

export const ANTHROPIC_VERSION = '2023-06-01';

function trimBase(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

/** The endpoint a base URL maps to for each style. */
export function endpointFor(provider: LlmProvider, baseUrl: string): string {
  const base = trimBase(baseUrl);
  if (provider === 'anthropic') return /\/v1$/.test(base) ? `${base}/messages` : `${base}/v1/messages`;
  return `${base}/chat/completions`;
}

/** The origin to request as an optional host permission when settings are saved. */
export function originOf(baseUrl: string): string | null {
  try {
    return new URL(trimBase(baseUrl)).origin;
  } catch {
    return null;
  }
}

export interface LlmTool {
  name: string;
  description: string;
  /** JSON Schema (draft-7) of the tool input. */
  inputSchema: Record<string, unknown>;
}

export interface LlmReply {
  /** The model's text, if any. */
  text: string;
  /** The arguments of the tool call, already parsed from JSON; null without a tool call. */
  toolInput: unknown;
}

/** Headers and body of one request, streamed or not. */
export function requestFor(
  provider: LlmProvider,
  config: LlmConfig,
  prompt: string,
  tool: LlmTool | undefined,
  stream: boolean,
  maxTokens: number,
): { headers: Record<string, string>; body: string } {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  let body: string;
  if (provider === 'anthropic') {
    headers['x-api-key'] = config.apiKey;
    headers['anthropic-version'] = ANTHROPIC_VERSION;
    body = JSON.stringify({
      model: config.model,
      max_tokens: maxTokens,
      stream,
      messages: [{ role: 'user', content: prompt }],
      ...(tool
        ? {
            tools: [{ name: tool.name, description: tool.description, input_schema: tool.inputSchema }],
            tool_choice: { type: 'tool', name: tool.name },
          }
        : {}),
    });
  } else {
    headers['Authorization'] = `Bearer ${config.apiKey}`;
    body = JSON.stringify({
      model: config.model,
      stream,
      messages: [{ role: 'user', content: prompt }],
      ...(tool
        ? {
            tools: [
              { type: 'function', function: { name: tool.name, description: tool.description, parameters: tool.inputSchema } },
            ],
            tool_choice: { type: 'function', function: { name: tool.name } },
          }
        : {}),
    });
  }
  return { headers, body };
}

export class LlmError extends Error {}

/** What the model streams back, as it comes in (see callLlmStreamed in call.ts). */
export type LlmStreamEvent =
  | { type: 'text'; delta: string }
  /** A tool call started (its name), or more of its JSON arguments arrived. */
  | { type: 'tool'; name: string; phase: 'start' | 'input'; delta: string };

function parseArguments(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

/** A whole (non-streamed) reply body. */
export function readWholeReply(provider: LlmProvider, text: string): LlmReply {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new LlmError('The AI provider returned something that is not JSON.');
  }
  return provider === 'anthropic' ? readAnthropic(parsed) : readOpenAi(parsed);
}

export function readAnthropic(parsed: unknown): LlmReply {
  const content = (parsed as { content?: unknown })?.content;
  if (!Array.isArray(content)) throw new LlmError('The AI provider returned no content.');
  let text = '';
  let toolInput: unknown = null;
  for (const part of content as Array<Record<string, unknown>>) {
    if (part['type'] === 'text' && typeof part['text'] === 'string') text += part['text'];
    if (part['type'] === 'tool_use') toolInput = parseArguments(part['input']);
  }
  return { text, toolInput };
}

export function readOpenAi(parsed: unknown): LlmReply {
  const choices = (parsed as { choices?: unknown })?.choices;
  const message = Array.isArray(choices) ? (choices[0] as { message?: Record<string, unknown> })?.message : undefined;
  if (!message) throw new LlmError('The AI provider returned no message.');
  const text = typeof message['content'] === 'string' ? message['content'] : '';
  const calls = message['tool_calls'];
  const call = Array.isArray(calls) ? (calls[0] as { function?: { arguments?: unknown } }) : undefined;
  return { text, toolInput: call?.function ? parseArguments(call.function['arguments']) : null };
}
