/**
 * LLM providers (KEEP 5): any Anthropic-style or OpenAI-style API, including
 * Z.ai's coding plan (GLM models). The student pastes their own base URL,
 * model and key in Settings; the key lives in local extension storage only.
 * Calls run from the background service worker, never from a page.
 *
 * Results are requested through TOOL CALLING (function calling), which
 * current models follow more reliably than "reply with JSON". The plain-JSON
 * path remains as a fallback for models or gateways without tool support.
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
const TIMEOUT_MS = 90_000;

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

export class LlmError extends Error {}

/** Send one prompt, requesting a tool call, and return the reply. */
export async function callLlm(config: LlmConfig, prompt: string, tool?: LlmTool): Promise<LlmReply> {
  const provider = (config.provider === 'openai' ? 'openai' : 'anthropic') as LlmProvider;
  if (!config.baseUrl || !config.model || !config.apiKey) {
    throw new LlmError('Add the provider, base URL, model and API key in Settings first.');
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  let body: string;
  if (provider === 'anthropic') {
    headers['x-api-key'] = config.apiKey;
    headers['anthropic-version'] = ANTHROPIC_VERSION;
    body = JSON.stringify({
      model: config.model,
      max_tokens: 2000,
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

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(endpointFor(provider, config.baseUrl), {
      method: 'POST',
      headers,
      body,
      signal: controller.signal,
    });
  } catch (error) {
    throw new LlmError(
      error instanceof Error && error.name === 'AbortError'
        ? 'The AI provider timed out.'
        : `Could not reach the AI provider: ${String(error)}`,
    );
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text();
  if (!response.ok) {
    throw new LlmError(`The AI provider answered HTTP ${response.status}: ${text.slice(0, 300)}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new LlmError('The AI provider returned something that is not JSON.');
  }
  return provider === 'anthropic' ? readAnthropic(parsed) : readOpenAi(parsed);
}

function parseArguments(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function readAnthropic(parsed: unknown): LlmReply {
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

function readOpenAi(parsed: unknown): LlmReply {
  const choices = (parsed as { choices?: unknown })?.choices;
  const message = Array.isArray(choices) ? (choices[0] as { message?: Record<string, unknown> })?.message : undefined;
  if (!message) throw new LlmError('The AI provider returned no message.');
  const text = typeof message['content'] === 'string' ? message['content'] : '';
  const calls = message['tool_calls'];
  const call = Array.isArray(calls) ? (calls[0] as { function?: { arguments?: unknown } }) : undefined;
  return { text, toolInput: call?.function ? parseArguments(call.function['arguments']) : null };
}
