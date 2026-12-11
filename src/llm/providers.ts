/**
 * LLM providers (KEEP 5): any Anthropic-style or OpenAI-style API, including
 * Z.ai's coding plan. The student pastes their own base URL, model and key in
 * Settings; the key lives in local extension storage only. Calls run from the
 * background service worker, never from a page.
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

export class LlmError extends Error {}

/** Send one prompt and return the model's text. */
export async function callLlm(config: LlmConfig, prompt: string): Promise<string> {
  const provider = (config.provider === 'openai' ? 'openai' : 'anthropic') as LlmProvider;
  if (!config.baseUrl || !config.model || !config.apiKey) {
    throw new LlmError('Add the provider, base URL, model and API key in Settings first.');
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  let body: string;
  if (provider === 'anthropic') {
    headers['x-api-key'] = config.apiKey;
    headers['anthropic-version'] = ANTHROPIC_VERSION;
    body = JSON.stringify({ model: config.model, max_tokens: 2000, messages: [{ role: 'user', content: prompt }] });
  } else {
    headers['Authorization'] = `Bearer ${config.apiKey}`;
    body = JSON.stringify({ model: config.model, messages: [{ role: 'user', content: prompt }] });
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
  return extractText(provider, text);
}

function extractText(provider: LlmProvider, text: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new LlmError('The AI provider returned something that is not JSON.');
  }
  const data = parsed as Record<string, unknown>;
  if (provider === 'anthropic') {
    const content = data['content'];
    if (Array.isArray(content)) {
      const joined = content
        .map((part) => (part as { text?: unknown })?.text)
        .filter((part): part is string => typeof part === 'string')
        .join('');
      if (joined) return joined;
    }
  } else {
    const choices = data['choices'];
    const message = Array.isArray(choices) ? (choices[0] as { message?: { content?: unknown } })?.message : undefined;
    if (typeof message?.content === 'string') return message.content;
  }
  throw new LlmError('The AI provider returned no text.');
}
