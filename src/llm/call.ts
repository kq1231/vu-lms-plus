/**
 * The requests to the AI provider (src/llm/providers holds the presets,
 * endpoint and reply readers): one prompt with a requested tool call, either
 * as a whole reply (callLlm) or streamed (callLlmStreamed). Calls run from
 * the background service worker, never from a page.
 */
import type { LlmConfig } from '@/core/schemas';
import { AI_STOPPED } from '@/core/llm/run';

import {
  ANTHROPIC_VERSION,
  LlmError,
  endpointFor,
  requestFor,
  readAnthropic,
  readOpenAi,
  readWholeReply,
  type LlmProvider,
  type LlmReply,
  type LlmStreamEvent,
  type LlmTool,
} from './providers';
import { createStreamAccumulator } from './stream';

const TIMEOUT_MS = 90_000;

function checkedConfig(config: LlmConfig): LlmProvider {
  const provider = (config.provider === 'openai' ? 'openai' : 'anthropic') as LlmProvider;
  if (!config.baseUrl || !config.model || !config.apiKey) {
    throw new LlmError('Add the provider, base URL, model and API key in Settings first.');
  }
  return provider;
}

function networkError(error: unknown): LlmError {
  if (error instanceof LlmError) return error;
  return new LlmError(
    error instanceof Error && error.name === 'AbortError'
      ? 'The AI provider timed out.'
      : `Could not reach the AI provider: ${String(error)}`,
  );
}

/** Send one prompt, requesting a tool call, and return the reply. */
export async function callLlm(config: LlmConfig, prompt: string, tool?: LlmTool): Promise<LlmReply> {
  const provider = checkedConfig(config);
  const { headers, body } = requestFor(provider, config, prompt, tool, false, 2000);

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
    throw networkError(error);
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text();
  if (!response.ok) {
    throw new LlmError(`The AI provider answered HTTP ${response.status}: ${text.slice(0, 300)}`);
  }
  return readWholeReply(provider, text);
}

/**
 * Same request as callLlm, but streamed: `onEvent` receives the model's text
 * and tool-call arguments as they arrive, so a live view can show them. The
 * timeout counts from the last received chunk, not from the start. Gateways
 * that do not stream (plain JSON reply, or a 400 for `stream`) are answered
 * through the non-streaming call instead.
 */
export async function callLlmStreamed(
  config: LlmConfig,
  prompt: string,
  tool: LlmTool | undefined,
  onEvent: (event: LlmStreamEvent) => void,
  /** Output budget. One reply carries every result, so it scales with the batch. */
  maxTokens = 2000,
  /** Abort it to stop the run (the student pressed Stop). */
  signal?: AbortSignal,
): Promise<LlmReply> {
  const provider = checkedConfig(config);
  const { headers, body } = requestFor(provider, config, prompt, tool, true, maxTokens);

  const controller = new AbortController();
  // The signal both cancels the fetch and ends the wait: a gateway that keeps
  // a connection open must not keep the run alive after Stop.
  const aborted = new Promise<never>((_, reject) => {
    signal?.addEventListener(
      'abort',
      () => {
        controller.abort();
        reject(new LlmError(AI_STOPPED));
      },
      { once: true },
    );
  });
  let timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  // A live stream keeps the request alive; only silence times it out.
  const heard = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  };
  try {
    let response: Response;
    try {
      response = await Promise.race([
        fetch(endpointFor(provider, config.baseUrl), {
          method: 'POST',
          headers,
          body,
          signal: controller.signal,
        }),
        aborted,
      ]);
    } catch (error) {
      throw networkError(error);
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!response.ok) {
      const text = await response.text();
      if ([400, 404, 415, 422].includes(response.status)) return callLlm(config, prompt, tool);
      throw new LlmError(`The AI provider answered HTTP ${response.status}: ${text.slice(0, 300)}`);
    }
    // A gateway may ignore `stream` and answer with plain JSON.
    if (!contentType.includes('event-stream') || response.body === null) {
      return readWholeReply(provider, await response.text());
    }

    const accumulate = createStreamAccumulator(provider, onEvent);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      heard();
      const { done, value } = await Promise.race([reader.read(), aborted]);
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf('\n');
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf('\n');
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') continue;
        let event: unknown;
        try {
          event = JSON.parse(data);
        } catch {
          continue; // a keep-alive comment or a torn frame; never fatal
        }
        accumulate.push(event);
      }
    }
    return accumulate.reply();
  } catch (error) {
    if (signal?.aborted) throw new LlmError(AI_STOPPED);
    throw networkError(error);
  } finally {
    clearTimeout(timer);
  }
}
