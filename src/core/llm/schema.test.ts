import { describe, expect, it } from 'vitest';

import { extractJson, LLM_BATCH_SIZE, LlmBatchResultSchema } from './schema';

const reply = {
  results: [
    {
      id: '237286',
      summary: 'Quiz 3 was extended.',
      importance: 'high',
      events: [
        { kind: 'quiz', title: 'Quiz 3', start_date: null, end_date: '2026-12-06', link: null, track: false },
      ],
    },
    { id: '236904', summary: 'Mid-term details.', importance: 'normal', events: [] },
  ],
};

describe('announcement AI reply validation', () => {
  it('accepts a bare JSON object', () => {
    expect(LlmBatchResultSchema.parse(extractJson(JSON.stringify(reply))).results).toHaveLength(2);
  });

  it('reads a fenced block and prose around the object', () => {
    const fenced = '```json\n' + JSON.stringify(reply) + '\n```';
    expect(extractJson(fenced)).toEqual(reply);
    expect(extractJson('Here it is: ' + JSON.stringify(reply) + ' — done.')).toEqual(reply);
  });

  it('returns null for unusable text instead of throwing', () => {
    expect(extractJson('no json here')).toBeNull();
    expect(extractJson('{not valid')).toBeNull();
  });

  it('rejects an unknown importance, an unknown kind and a missing id', () => {
    const bad = { results: [{ ...reply.results[0], importance: 'urgent' }] };
    expect(LlmBatchResultSchema.safeParse(bad).success).toBe(false);
    const badKind = { results: [{ ...reply.results[0], events: [{ ...reply.results[0]!.events[0], kind: 'party' }] }] };
    expect(LlmBatchResultSchema.safeParse(badKind).success).toBe(false);
    const noId = { results: [{ summary: 'x', importance: 'low', events: [] }] };
    expect(LlmBatchResultSchema.safeParse(noId).success).toBe(false);
  });

  it('batches five announcements per call', () => {
    expect(LLM_BATCH_SIZE).toBe(5);
  });
});
