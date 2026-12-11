import { describe, expect, it } from 'vitest';

import {
  IDLE_STATE,
  isStaleRunning,
  lastCompletedAt,
  reduceSyncEvent,
  type SyncEvent,
  type SyncState,
} from './status';
import type { CourseRunSummary } from './status';

function course(code: string, ok = true): CourseRunSummary {
  return {
    courseCode: code,
    ok,
    items: ok ? 3 : 0,
    announcements: ok ? 2 : 0,
    pages: [],
  };
}

const ev = (e: SyncEvent): SyncEvent => e;

describe('sync status reducer', () => {
  it('starts idle and resets back to idle', () => {
    expect(IDLE_STATE).toEqual({ status: 'idle' });
    const running = reduceSyncEvent(IDLE_STATE, ev({ type: 'started', runId: 'r1', at: '2026-12-11T10:00:00', totalCourses: 8 }));
    expect(running.status).toBe('running');
    expect(reduceSyncEvent(running, ev({ type: 'reset' }))).toEqual(IDLE_STATE);
  });

  it('running -> done keeps startedAt and the per-course results', () => {
    let state: SyncState = IDLE_STATE;
    state = reduceSyncEvent(state, ev({ type: 'started', runId: 'r1', at: '2026-12-11T10:00:00', totalCourses: 2 }));
    state = reduceSyncEvent(state, ev({ type: 'progress', runId: 'r1', progress: { current: 1, total: 2, courseCode: 'CS101', step: 'quizzes' } }));
    expect(state).toMatchObject({ status: 'running', progress: { current: 1, step: 'quizzes' } });
    state = reduceSyncEvent(state, ev({ type: 'course', runId: 'r1', course: course('CS101') }));
    state = reduceSyncEvent(state, ev({ type: 'course', runId: 'r1', course: course('CS201', false) }));
    state = reduceSyncEvent(state, ev({
      type: 'finished', runId: 'r1', at: '2026-12-11T10:01:00', outcome: 'done',
      courses: [course('CS101'), course('CS201', false)],
    }));
    expect(state).toEqual({
      status: 'done',
      runId: 'r1',
      startedAt: '2026-12-11T10:00:00',
      finishedAt: '2026-12-11T10:01:00',
      courses: [course('CS101'), course('CS201', false)],
    });
    expect(lastCompletedAt(state)).toBe('2026-12-11T10:01:00');
    expect(lastCompletedAt(IDLE_STATE)).toBeNull();
  });

  it('replaces a repeated course summary instead of duplicating it', () => {
    let state: SyncState = IDLE_STATE;
    state = reduceSyncEvent(state, ev({ type: 'started', runId: 'r1', at: 'x', totalCourses: 1 }));
    state = reduceSyncEvent(state, ev({ type: 'course', runId: 'r1', course: course('CS101') }));
    state = reduceSyncEvent(state, ev({ type: 'course', runId: 'r1', course: course('CS101') }));
    expect(state.status === 'running' && state.courses).toHaveLength(1);
  });

  it('sign-in-required mid-run keeps the courses already done', () => {
    let state: SyncState = IDLE_STATE;
    state = reduceSyncEvent(state, ev({ type: 'started', runId: 'r2', at: 'a', totalCourses: 8 }));
    state = reduceSyncEvent(state, ev({ type: 'course', runId: 'r2', course: course('CS101') }));
    state = reduceSyncEvent(state, ev({
      type: 'finished', runId: 'r2', at: 'b', outcome: 'signin-required',
      courses: [], message: 'Session expired.',
    }));
    expect(state).toMatchObject({
      status: 'signin-required',
      message: 'Session expired.',
      courses: [course('CS101')],
    });
  });

  it('error finish without courses falls back to the accumulated ones', () => {
    let state: SyncState = IDLE_STATE;
    state = reduceSyncEvent(state, ev({ type: 'started', runId: 'r3', at: 'a', totalCourses: 3 }));
    state = reduceSyncEvent(state, ev({ type: 'course', runId: 'r3', course: course('CS101') }));
    state = reduceSyncEvent(state, ev({ type: 'finished', runId: 'r3', at: 'b', outcome: 'error', courses: [], message: 'boom' }));
    expect(state).toMatchObject({ status: 'error', message: 'boom', courses: [course('CS101')] });
  });

  it('ignores stale events from a previous run', () => {
    let state: SyncState = IDLE_STATE;
    state = reduceSyncEvent(state, ev({ type: 'started', runId: 'r4', at: 'a', totalCourses: 2 }));
    state = reduceSyncEvent(state, ev({ type: 'started', runId: 'r5', at: 'b', totalCourses: 2 }));
    const afterStale = reduceSyncEvent(state, ev({ type: 'course', runId: 'r4', course: course('CS101') }));
    expect(afterStale).toEqual(state); // r4 event ignored while r5 runs
    const afterFinish = reduceSyncEvent(afterStale, ev({
      type: 'finished', runId: 'r4', at: 'c', outcome: 'done', courses: [course('CS101')],
    }));
    expect(afterFinish).toEqual(state); // finished for the wrong run is ignored too
  });

  it('marks long-running runs stale but fresh ones not', () => {
    const running = reduceSyncEvent(IDLE_STATE, ev({ type: 'started', runId: 'r6', at: '2026-12-11T10:00:00', totalCourses: 1 }));
    expect(isStaleRunning(running, new Date('2026-12-11T10:06:00'))).toBe(true);
    expect(isStaleRunning(running, new Date('2026-12-11T10:02:00'))).toBe(false);
    expect(isStaleRunning(IDLE_STATE, new Date('2026-12-11T10:06:00'))).toBe(false);
  });
});
