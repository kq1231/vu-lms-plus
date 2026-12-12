import { describe, expect, it } from 'vitest';

import type { LlmStreamEvent, LlmReply } from './providers';
import { createStreamAccumulator, LlmStreamError } from './stream';

function run(provider: 'openai' | 'anthropic', events: unknown[]): { reply: LlmReply; seen: LlmStreamEvent[] } {
  const seen: LlmStreamEvent[] = [];
  const accumulator = createStreamAccumulator(provider, (event) => seen.push(event));
  for (const event of events) accumulator.push(event);
  return { reply: accumulator.reply(), seen };
}

describe('createStreamAccumulator (OpenAI-style chunks)', () => {
  it('joins streamed text and reports each delta as it arrives', () => {
    const { reply, seen } = run('openai', [
      { choices: [{ delta: { content: 'Summar' } }] },
      { choices: [{ delta: { content: 'y: quiz' } }] },
      { choices: [{ delta: {} }] },
    ]);
    expect(reply).toEqual({ text: 'Summary: quiz', toolInput: null });
    expect(seen).toEqual([
      { type: 'text', delta: 'Summar' },
      { type: 'text', delta: 'y: quiz' },
    ]);
  });

  it('assembles a tool call from name + argument fragments and parses the JSON once', () => {
    const { reply, seen } = run('openai', [
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { name: 'report_announcements', arguments: '' } }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '{"results":[' } }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '{"id":"a1"}]}' } }] } }] },
    ]);
    expect(reply.toolInput).toEqual({ results: [{ id: 'a1' }] });
    expect(reply.text).toBe('');
    expect(seen[0]).toEqual({ type: 'tool', name: 'report_announcements', phase: 'start', delta: '' });
    expect(seen.slice(1).map((event) => (event.type === 'tool' ? event.delta : ''))).toEqual(['{"results":[', '{"id":"a1"}]}']);
  });

  it('leaves toolInput null when the arguments never parse as JSON', () => {
    const { reply } = run('openai', [
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { name: 'x', arguments: 'not json' } }] } }] },
    ]);
    expect(reply.toolInput).toBeNull();
  });

  it('throws on an in-stream error object and ignores junk frames', () => {
    const accumulator = createStreamAccumulator('openai', () => undefined);
    expect(() => accumulator.push('data: not json')).not.toThrow();
    expect(() => accumulator.push({ choices: [] })).not.toThrow();
    expect(() => accumulator.push({ error: { message: 'rate limited' } })).toThrowError(LlmStreamError);
  });
});

describe('createStreamAccumulator (Anthropic-style events)', () => {
  it('joins text_delta blocks', () => {
    const { reply } = run('anthropic', [
      { type: 'content_block_start', content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hello ' } },
      { type: 'content_block_delta', delta: { type: 'text_delta', text: 'there' } },
      { type: 'content_block_stop' },
      { type: 'message_stop' },
    ]);
    expect(reply).toEqual({ text: 'Hello there', toolInput: null });
  });

  it('assembles a tool_use block from partial JSON deltas', () => {
    const { reply, seen } = run('anthropic', [
      { type: 'content_block_start', content_block: { type: 'tool_use', name: 'report_announcements', input: {} } },
      { type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '{"results":' } },
      { type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '[]}' } },
      { type: 'content_block_stop' },
    ]);
    expect(reply.toolInput).toEqual({ results: [] });
    expect(seen[0]).toEqual({ type: 'tool', name: 'report_announcements', phase: 'start', delta: '' });
  });

  it('throws on an error event', () => {
    expect(() =>
      run('anthropic', [{ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }]),
    ).toThrowError(/Overloaded/);
  });
});
