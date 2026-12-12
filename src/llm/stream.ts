/**
 * Turns the provider's stream events (server-sent events, one JSON object
 * per frame) into the model's text and tool call, both at the end (the
 * reply) and along the way (deltas for a live view). Pure: no fetch here.
 */
import type { LlmProvider, LlmReply, LlmStreamEvent } from './providers';

export class LlmStreamError extends Error {}

export interface StreamAccumulator {
  /** One parsed stream event from the provider. Throws LlmStreamError when the stream carries an error. */
  push(event: unknown): void;
  /** The complete reply. Call after the stream ended. */
  reply(): LlmReply;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function parseArguments(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export function createStreamAccumulator(
  provider: LlmProvider,
  emit: (event: LlmStreamEvent) => void,
): StreamAccumulator {
  let body = '';

  if (provider === 'anthropic') {
    let block: 'text' | 'tool' | null = null;
    let toolName = '';
    let toolJson = '';
    let toolInput: unknown = null;
    let toolSeen = false;
    return {
      push(event) {
        if (!isRecord(event)) return;
        const type = event['type'];
        if (type === 'error') {
          throw new LlmStreamError(text(isRecord(event['error']) ? event['error']['message'] : event['message']) || 'The AI stream reported an error.');
        }
        if (type === 'content_block_start') {
          const start = event['content_block'];
          if (isRecord(start) && start['type'] === 'tool_use') {
            block = 'tool';
            toolName = text(start['name']);
            toolJson = '';
            toolInput = start['input'] ?? null;
            toolSeen = true;
            emit({ type: 'tool', name: toolName, phase: 'start', delta: '' });
          } else {
            block = 'text';
          }
        } else if (type === 'content_block_delta') {
          const delta = event['delta'];
          if (!isRecord(delta)) return;
          if (delta['type'] === 'text_delta') {
            block = 'text';
            const chunk = text(delta['text']);
            body += chunk;
            emit({ type: 'text', delta: chunk });
          } else if (delta['type'] === 'input_json_delta') {
            block = 'tool';
            const chunk = text(delta['partial_json']);
            toolJson += chunk;
            emit({ type: 'tool', name: toolName, phase: 'input', delta: chunk });
          }
        } else if (type === 'content_block_stop') {
          block = null;
        }
      },
      reply() {
        return { text: body, toolInput: toolSeen ? (toolJson ? parseArguments(toolJson) : toolInput) : null };
      },
    };
  }

  // OpenAI-style: tool calls arrive as indexed fragments.
  const calls = new Map<number, { name: string; arguments: string }>();
  return {
    push(event) {
      if (!isRecord(event)) return;
      if (event['error'] !== undefined) {
        throw new LlmStreamError(text(isRecord(event['error']) ? event['error']['message'] : event['error']) || 'The AI stream reported an error.');
      }
      const choices = event['choices'];
      const delta = Array.isArray(choices) && isRecord(choices[0]) ? choices[0]['delta'] : null;
      if (!isRecord(delta)) return;
      if (typeof delta['content'] === 'string') {
        body += delta['content'];
        emit({ type: 'text', delta: delta['content'] });
      }
      const fragments = delta['tool_calls'];
      if (!Array.isArray(fragments)) return;
      for (const fragment of fragments) {
        if (!isRecord(fragment)) continue;
        const index = typeof fragment['index'] === 'number' ? fragment['index'] : 0;
        const call = calls.get(index) ?? { name: '', arguments: '' };
        const fn = isRecord(fragment['function']) ? fragment['function'] : {};
        const name = text(fn['name']);
        if (name) {
          if (!call.name) emit({ type: 'tool', name, phase: 'start', delta: '' });
          call.name += name;
        }
        const args = text(fn['arguments']);
        if (args) {
          call.arguments += args;
          emit({ type: 'tool', name: call.name, phase: 'input', delta: args });
        }
        calls.set(index, call);
      }
    },
    reply() {
      const first = calls.size > 0 ? [...calls.entries()].sort((a, b) => a[0] - b[0])[0]![1] : null;
      return { text: body, toolInput: first && first.arguments ? parseArguments(first.arguments) : null };
    },
  };
}
