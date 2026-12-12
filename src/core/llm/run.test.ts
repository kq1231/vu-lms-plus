import { describe, expect, it } from 'vitest';

import {
  AI_LOG_MAX_ENTRIES,
  AI_LOG_MAX_CHARS,
  AI_STALE_MS,
  aiRunHeading,
  aiRunStale,
  appendAiLog,
  formatAiLog,
  type AiRunState,
} from './run';
import { IDLE_STATE, syncStatusText } from '../sync/status';

const at = '2026-12-12T10:00:00.000Z';
const running: AiRunState = {
  status: 'running',
  startedAt: at,
  updatedAt: at,
  total: 12,
  processed: 5,
  failed: 0,
  ids: [],
  log: [],
};

describe('appendAiLog', () => {
  it('merges streamed text into the previous text entry instead of adding one entry per token', () => {
    let log = appendAiLog([], { at, kind: 'step', text: 'call 1' });
    log = appendAiLog(log, { at, kind: 'text', text: 'Sum' });
    log = appendAiLog(log, { at, kind: 'text', text: 'mary' });
    expect(log).toHaveLength(2);
    expect(log[1]!.text).toBe('Summary');
  });

  it('starts a new entry when the kind changes, so a tool call after text is its own block', () => {
    let log = appendAiLog([], { at, kind: 'text', text: 'a' });
    log = appendAiLog(log, { at, kind: 'tool', text: '{"r' });
    log = appendAiLog(log, { at, kind: 'tool', text: '"}' });
    expect(log.map((entry) => entry.kind)).toEqual(['text', 'tool']);
    expect(log[1]!.text).toBe('{"r"}');
  });

  it('stays bounded: entry count and entry length', () => {
    let log: ReturnType<typeof appendAiLog> = [];
    for (let index = 0; index < AI_LOG_MAX_ENTRIES + 50; index += 1) {
      log = appendAiLog(log, { at, kind: 'step', text: `step ${index}` });
    }
    expect(log).toHaveLength(AI_LOG_MAX_ENTRIES);
    expect(log.at(-1)!.text).toBe(`step ${AI_LOG_MAX_ENTRIES + 49}`);
    let text = appendAiLog([], { at, kind: 'text', text: 'x' });
    for (let index = 0; index < 40; index += 1) {
      text = appendAiLog(text, { at, kind: 'text', text: 'y'.repeat(1000) });
    }
    expect(text).toHaveLength(1);
    expect(text[0]!.text.length).toBe(AI_LOG_MAX_CHARS);
  });
});

describe('aiRunStale', () => {
  it('is false for finished runs and fresh ones, true after AI_STALE_MS without an update', () => {
    const now = new Date('2026-12-12T10:05:00.000Z');
    expect(aiRunStale(running, new Date('2026-12-12T10:02:00.000Z'))).toBe(false);
    expect(aiRunStale(running, now)).toBe(true);
    expect(aiRunStale({ ...running, status: 'done' }, now)).toBe(false);
    expect(now.getTime() - new Date(at).getTime()).toBeGreaterThan(AI_STALE_MS);
  });
});

describe('formatAiLog', () => {
  it('names the run outcome, lists every failed announcement with its reason, and the activity', () => {
    const text = formatAiLog(
      {
        ...running,
        status: 'error',
        finishedAt: at,
        error: 'The AI provider answered HTTP 401',
        log: [
          { at, kind: 'step', text: 'Call 1 of 2: sending 5 announcements' },
          { at, kind: 'text', text: 'partial reply' },
          { at, kind: 'error', text: 'Not saved: The AI provider answered HTTP 401' },
        ],
      },
      [{ courseCode: 'CS101', title: 'Quiz postponed', error: 'The AI provider answered HTTP 401' }],
    );
    expect(text).toContain('Status:   Stopped — 5 of 12 processed, 0 not saved: The AI provider answered HTTP 401');
    expect(text).toContain('- [CS101] Quiz postponed');
    expect(text).toContain('Call 1 of 2: sending 5 announcements');
    expect(text).toContain('partial reply');
    expect(aiRunHeading(running)).toBe('Running — 5 of 12 processed, 0 not saved');
  });
});

describe('syncStatusText (the one line every sync button shows)', () => {
  it('describes each state', () => {
    expect(syncStatusText(IDLE_STATE)).toBe('Not synced yet');
    expect(
      syncStatusText({
        status: 'running',
        runId: 'r',
        startedAt: at,
        progress: { current: 2, total: 8, courseCode: 'CS201P', step: 'assignments' },
        courses: [],
      }),
    ).toBe('Course 3 of 8: CS201P · assignments…');
    expect(
      syncStatusText({
        status: 'running',
        runId: 'r',
        startedAt: at,
        progress: { current: 0, total: 0, step: 'home' },
        courses: [],
      }),
    ).toBe('Reading the course list…');
    expect(
      syncStatusText({
        status: 'done',
        runId: 'r',
        startedAt: at,
        finishedAt: at,
        courses: [{ courseCode: 'A', ok: true }, { courseCode: 'B', ok: false }].map((course) => ({
          ...course,
          items: 0,
          announcements: 0,
          pages: [],
        })),
      }),
    ).toBe('Synced 1 of 2 courses');
  });
});
