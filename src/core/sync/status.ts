/**
 * Sync status model (plan M3 d): idle / running (progress) / done (per-course
 * results) / sign-in-required / error. Pure zod + a pure reducer so the
 * background (which owns the persisted state in browser.storage.local under
 * the `syncState` key) stays stateless across service-worker restarts, and so
 * every transition is unit-testable.
 */
import { z } from 'zod';

export const SyncStepSchema = z.enum([
  'home',
  'quizzes',
  'assignments',
  'gdb',
  'announcements',
  'announcement-body',
  'course-home',
]);
export type SyncStep = z.infer<typeof SyncStepSchema>;

/** One fetched LMS page and what the parser made of it. */
export const PageReportSchema = z.object({
  kind: SyncStepSchema,
  /** Course the page belongs to ('home' step reports none). */
  courseCode: z.string().optional(),
  outcome: z.enum(['ok', 'empty', 'skipped', 'login-required', 'unrecognised', 'fetch-error']),
  httpStatus: z.number().int().optional(),
  itemCount: z.number().int().nonnegative().optional(),
  announcementCount: z.number().int().nonnegative().optional(),
  skippedCount: z.number().int().nonnegative().optional(),
  /** Human note for failures; empty/omitted otherwise. */
  error: z.string().optional(),
});
export type PageReport = z.infer<typeof PageReportSchema>;

/** Per-course result shown in the UI: pages read, counts, error. */
export const CourseRunSummarySchema = z.object({
  courseCode: z.string().min(1),
  ok: z.boolean(),
  error: z.string().optional(),
  items: z.number().int().nonnegative().default(0),
  announcements: z.number().int().nonnegative().default(0),
  pages: z.array(PageReportSchema).default([]),
});
export type CourseRunSummary = z.infer<typeof CourseRunSummarySchema>;

export const SyncProgressSchema = z.object({
  current: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  courseCode: z.string().optional(),
  step: SyncStepSchema.optional(),
});
export type SyncProgress = z.infer<typeof SyncProgressSchema>;

const CoursesField = { courses: z.array(CourseRunSummarySchema).default([]) } as const;

export const SyncStateSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('idle') }),
  z.object({
    status: z.literal('running'),
    runId: z.string().min(1),
    startedAt: z.string().min(1),
    progress: SyncProgressSchema,
    ...CoursesField,
  }),
  z.object({
    status: z.literal('done'),
    runId: z.string().min(1),
    startedAt: z.string().min(1),
    finishedAt: z.string().min(1),
    ...CoursesField,
  }),
  z.object({
    status: z.literal('signin-required'),
    runId: z.string().optional(),
    at: z.string().min(1),
    message: z.string().min(1).default('Please sign in to the LMS.'),
    ...CoursesField,
  }),
  z.object({
    status: z.literal('error'),
    runId: z.string().optional(),
    at: z.string().min(1),
    message: z.string().min(1),
    ...CoursesField,
  }),
]);
export type SyncState = z.infer<typeof SyncStateSchema>;

export const IDLE_STATE: SyncState = { status: 'idle' };

/** Events the reducer accepts; the content script's messages map onto these. */
export const SyncEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('started'),
    runId: z.string().min(1),
    at: z.string().min(1),
    totalCourses: z.number().int().nonnegative(),
  }),
  z.object({ type: z.literal('progress'), runId: z.string().min(1), progress: SyncProgressSchema }),
  z.object({
    type: z.literal('course'),
    runId: z.string().min(1),
    course: CourseRunSummarySchema,
  }),
  z.object({
    type: z.literal('finished'),
    runId: z.string().min(1),
    at: z.string().min(1),
    outcome: z.enum(['done', 'signin-required', 'error']),
    courses: z.array(CourseRunSummarySchema).default([]),
    message: z.string().optional(),
  }),
  z.object({ type: z.literal('reset') }),
]);
export type SyncEvent = z.infer<typeof SyncEventSchema>;

/**
 * Pure state transition. Events for a runId other than the active run are
 * ignored (stale messages after a restart must not corrupt state); `finished`
 * is accepted whenever the runId matches OR no run is active, so a finished
 * message that races a restart still lands.
 */
export function reduceSyncEvent(state: SyncState, event: SyncEvent): SyncState {
  switch (event.type) {
    case 'reset':
      return IDLE_STATE;
    case 'started':
      return {
        status: 'running',
        runId: event.runId,
        startedAt: event.at,
        progress: { current: 0, total: event.totalCourses },
        courses: [],
      };
    case 'progress': {
      if (state.status !== 'running' || state.runId !== event.runId) return state;
      return { ...state, progress: event.progress };
    }
    case 'course': {
      if (state.status !== 'running' || state.runId !== event.runId) return state;
      const others = state.courses.filter((c) => c.courseCode !== event.course.courseCode);
      return { ...state, courses: [...others, event.course] };
    }
    case 'finished': {
      const active = state.status === 'running' ? state : null;
      if (active && active.runId !== event.runId) return state;
      const startedAt = active?.startedAt ?? event.at;
      const courses = event.courses.length > 0 ? event.courses : (active?.courses ?? []);
      if (event.outcome === 'done') {
        return {
          status: 'done',
          runId: event.runId,
          startedAt,
          finishedAt: event.at,
          courses,
        };
      }
      if (event.outcome === 'signin-required') {
        return {
          status: 'signin-required',
          runId: event.runId,
          at: event.at,
          message: event.message ?? 'Please sign in to the LMS.',
          courses,
        };
      }
      return {
        status: 'error',
        runId: event.runId,
        at: event.at,
        message: event.message ?? 'Sync failed.',
        courses,
      };
    }
  }
}

/** Human name of a sync step, for the progress line every sync button shows. */
const STEP_LABEL: Record<SyncStep, string> = {
  home: 'course list',
  quizzes: 'quizzes',
  assignments: 'assignments',
  gdb: 'GDBs',
  announcements: 'announcements',
  'announcement-body': 'announcement bodies',
  'course-home': 'course home',
};

/**
 * One short line describing a sync state, shared by every surface that shows
 * sync progress (dashboard, popup, floating menu) so they always agree.
 */
export function syncStatusText(state: SyncState): string {
  switch (state.status) {
    case 'idle':
      return 'Not synced yet';
    case 'running': {
      const { current, total, courseCode, step } = state.progress;
      if (total === 0) return step === 'home' ? 'Reading the course list…' : 'Syncing…';
      const where = [courseCode, step && step !== 'home' ? STEP_LABEL[step] : null].filter(Boolean).join(' · ');
      return `Course ${Math.min(current + 1, total)} of ${total}${where ? `: ${where}` : ''}…`;
    }
    case 'done': {
      const failed = state.courses.filter((course) => !course.ok).length;
      if (state.courses.length === 0) return 'Synced';
      return failed === 0
        ? `Synced ${state.courses.length} courses`
        : `Synced ${state.courses.length - failed} of ${state.courses.length} courses`;
    }
    case 'signin-required':
      return 'Sign in to the LMS';
    default:
      return 'Sync failed';
  }
}

/** A run is stale when it has been "running" far longer than any sync can take. */
const STALE_RUN_MS = 5 * 60_000;

export function isStaleRunning(state: SyncState, now: Date): boolean {
  if (state.status !== 'running') return false;
  const started = Date.parse(state.startedAt);
  return Number.isFinite(started) && now.getTime() - started > STALE_RUN_MS;
}

/** When the last successful sync finished (drives the auto-sync throttle). */
export function lastCompletedAt(state: SyncState): string | null {
  return state.status === 'done' ? state.finishedAt : null;
}
