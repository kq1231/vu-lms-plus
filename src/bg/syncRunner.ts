/**
 * Sync runner (M3 c): the background's orchestration of one read-only sync.
 * Prevents concurrent runs, routes the run command to a live LMS tab (or
 * opens one), persists progress/results through the pure reducer, applies
 * per-course results to Dexie immediately (partial failure never wipes) and
 * refreshes the toolbar badge.
 */
import {
  LECTURES_RUN,
  SYNC_COURSE,
  SYNC_FINISHED,
  SYNC_PROGRESS,
  SYNC_RUN,
  SyncCourseMessageSchema,
  SyncFinishedMessageSchema,
  SyncProgressMessageSchema,
  SyncRunCommandSchema,
  AckSchema,
  type Ack,
} from '@/core/sync/protocol';
import { canAutoSyncNow } from '@/core/sync/throttle';
import { IDLE_STATE, lastCompletedAt } from '@/core/sync/status';
import { DEFAULT_SETTINGS, SettingsSchema, parseSafely } from '@/core/schemas';
import { browser } from 'wxt/browser';
import { applyCourseSync, applyLectures, lecturesCacheFresh } from './syncWriter';
import {
  applySyncEvent,
  canStartSync,
  getPendingSync,
  getSyncState,
  setPendingSync,
  setSyncState,
} from './syncState';
import { updateBadge } from './badge';
import { openLmsTab, sendToAnyLmsTab } from './ipc';
import { getCourse } from '@/data/repos';

const IS_HOME_RE = /^\/home\.aspx\/?$/i;

async function syncPrefs(): Promise<{ intervalMinutes: number; syncOnOpen: boolean; requestDelayMs: number }> {
  try {
    const stored = await browser.storage.local.get('settings');
    const settings = parseSafely(SettingsSchema, stored['settings']);
    if (settings) return { ...DEFAULT_SETTINGS.syncPrefs, ...settings.syncPrefs };
  } catch {
    // fall back to defaults
  }
  return DEFAULT_SETTINGS.syncPrefs;
}

function newRunId(): string {
  return `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Start a sync (manual or auto). Resolves once the run has been dispatched
 * (or with a reason why it was not): the results arrive as messages.
 */
export async function startSync(
  reason: 'manual' | 'auto',
): Promise<{ started: boolean; runId?: string; reason?: string }> {
  const now = new Date();
  const gate = await canStartSync(now);
  if (!gate.ok) return { started: false, reason: gate.reason };

  const prefs = await syncPrefs();
  const runId = newRunId();
  const command = SyncRunCommandSchema.parse({
    type: SYNC_RUN,
    runId,
    delayMs: prefs.requestDelayMs,
    maxAnnouncementBodies: 10,
  });

  // The run is recorded BEFORE it is dispatched: every progress message that
  // follows is only accepted for a run the state already knows, so writing
  // `started` afterwards would drop the first updates (and never show one).
  await applySyncEvent({ type: 'started', runId, at: now.toISOString(), totalCourses: 0 });

  const target = await sendToAnyLmsTab(command);
  const abort = async (reason: string): Promise<{ started: boolean; runId: string; reason: string }> => {
    await setSyncState(IDLE_STATE);
    return { started: false, runId, reason };
  };
  if (!target) {
    // No live LMS tab: open one; the content script re-announces itself on
    // load and the pending flag reroutes the run there (the student may need
    // to sign in first).
    await setPendingSync({ reason, at: new Date().toISOString() });
    await openLmsTab();
    return abort('No LMS tab was open. The LMS was opened; the sync starts there (sign in if asked).');
  }

  await setPendingSync(null);
  const ack = AckSchema.safeParse(target.reply);
  if (!(ack.success && ack.data.accepted)) {
    return abort(ack.success ? (ack.data.reason ?? 'The LMS tab refused the run.') : 'The LMS tab gave no answer.');
  }
  return { started: true, runId };
}

/** content-ready handler: register + maybe auto-sync / reroute a pending run. */
export async function onContentReady(
  message: unknown,
  tabId: number | undefined,
  now: Date = new Date(),
): Promise<void> {
  if (tabId === undefined) return;
  const pathname = (message as { pathname?: string })?.pathname ?? '';
  const pending = await getPendingSync();
  if (pending) {
    await setPendingSync(null);
    await startSync(pending.reason);
    return;
  }
  if (!IS_HOME_RE.test(pathname)) return;
  const prefs = await syncPrefs();
  if (!prefs.syncOnOpen) return;
  const state = await getSyncState();
  if (!canAutoSyncNow(lastCompletedAt(state), now, prefs.intervalMinutes)) return;
  await startSync('auto');
}

/** Incoming progress message from the content script. */
export async function onSyncProgress(raw: unknown): Promise<void> {
  const msg = SyncProgressMessageSchema.parse(raw);
  await applySyncEvent({ type: 'progress', runId: msg.runId, progress: msg.progress });
}

/** Incoming per-course result: write to Dexie immediately, then update state. */
export async function onSyncCourse(raw: unknown, now: Date = new Date()): Promise<void> {
  const msg = SyncCourseMessageSchema.parse(raw);
  try {
    await applyCourseSync(msg.course, now);
  } catch (err) {
    // Invalid payload or write failure: record the course as failed instead
    // of losing the whole run.
    console.warn('[vlp] course write failed', err);
  }
  const summary = {
    courseCode: msg.course.courseCode,
    ok: msg.course.ok,
    error: msg.course.error,
    items: msg.course.items.length,
    announcements: msg.course.announcements.length,
    pages: msg.course.pages,
  };
  await applySyncEvent({ type: 'course', runId: msg.runId, course: summary });
  await updateBadge(now);
}

/** Incoming finished message: finalize state + badge. */
export async function onSyncFinished(raw: unknown, now: Date = new Date()): Promise<void> {
  const msg = SyncFinishedMessageSchema.parse(raw);
  await applySyncEvent({
    type: 'finished',
    runId: msg.runId,
    at: msg.finishedAt,
    outcome: msg.outcome,
    courses: msg.courses,
    message: msg.message,
  });
  await setPendingSync(null);
  await updateBadge(now);
}

/**
 * Lectures request from the dashboard (M3 f): serve from the course cache
 * when fresh (12 h), otherwise ask the LMS tab and store the result.
 */
export async function runLecturesRequest(
  courseCode: string,
  now: Date = new Date(),
): Promise<{ ok: boolean; cached?: boolean; error?: string }> {
  const course = await getCourse(courseCode.toUpperCase());
  if (course && lecturesCacheFresh(course, now)) {
    return { ok: true, cached: true };
  }
  const command = { type: LECTURES_RUN, courseCode: courseCode.toUpperCase() };
  const target = await sendToAnyLmsTab(command);
  if (!target) return { ok: false, error: 'No LMS tab is open. Open the LMS and try again.' };
  const reply = target.reply as { ok?: boolean; error?: string } | false;
  if (reply === false) return { ok: false, error: 'The LMS tab did not answer.' };
  if (!reply.ok) return { ok: false, error: reply.error ?? 'The course home page could not be loaded.' };
  const written = await applyLectures(reply, now);
  return written ? { ok: true } : { ok: false, error: 'The lectures result failed validation.' };
}

export const __testHooks = { IS_HOME_RE };
