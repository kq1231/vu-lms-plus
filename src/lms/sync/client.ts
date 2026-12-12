/**
 * Content-script side of the sync engine (M3): registers this LMS tab with
 * the background, answers the background's commands (sync run, lectures
 * fetch, debug capture) and streams progress/results back. The floating
 * panel reads the persisted state through onStoredSyncState, the same record
 * the dashboard and popup show.
 */
import { browser } from 'wxt/browser';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';

import {
  AckSchema,
  CONTENT_READY,
  ContentReadyMessageSchema,
  DEBUG_CAPTURE_RUN,
  DebugCaptureResponseSchema,
  DebugCaptureRunSchema,
  LecturesPayloadSchema,
  LecturesRunSchema,
  SYNC_COURSE,
  SYNC_FINISHED,
  SYNC_PROGRESS,
  SYNC_RUN,
  SyncPingCommandSchema,
  SyncCourseMessageSchema,
  SyncFinishedMessageSchema,
  SyncProgressMessageSchema,
  SyncRunCommandSchema,
} from '@/core/sync/protocol';
import { PingReplySchema, type Ack, type PingReply } from '@/core/sync/protocol';
import { IDLE_STATE, SyncStateSchema, type SyncState } from '@/core/sync/status';
import { runSync } from './engine';
import { runLectures } from './lectures';
import { exportDebugCapture } from './debug-capture';
import { SignInRequiredError } from './fetcher';

const STATE_KEY = 'syncState';

let runInFlight = false;
let runStartedAt = 0;
let initialized = false;

/** Longer than any real run: a tab never refuses new syncs forever. */
const RUN_MAX_MS = 10 * 60_000;

/** True while the engine of this tab is inside a run that can still report. */
function runIsLive(): boolean {
  return runInFlight && Date.now() - runStartedAt < RUN_MAX_MS;
}

/**
 * The persisted sync state, the single source of truth every sync button
 * reads (dashboard, popup and the floating menu on the LMS): a run started
 * from the dashboard shows its progress on the LMS page too, and the other
 * way round. Fires with the stored state once it is read, then on change.
 */
export function onStoredSyncState(listener: (state: SyncState) => void): () => void {
  const read = (value: unknown): void => {
    const parsed = SyncStateSchema.safeParse(value);
    listener(parsed.success ? parsed.data : IDLE_STATE);
  };
  void browser.storage.local
    .get(STATE_KEY)
    .then((stored) => read(stored[STATE_KEY]))
    .catch(() => undefined);
  const onChanged = (changes: Record<string, { newValue?: unknown }>, area: string): void => {
    if (area !== 'local' || !(STATE_KEY in changes)) return;
    read(changes[STATE_KEY]?.newValue);
  };
  browser.storage.onChanged.addListener(onChanged);
  return () => browser.storage.onChanged.removeListener(onChanged);
}

const TELL_TIMEOUT_MS = 5_000;

/**
 * Send a progress/result message. Bounded: a background that never answers
 * must not keep this tab waiting (it used to wait on the final message
 * before accepting another run, so one stuck reply refused every later sync).
 */
async function tell(raw: unknown): Promise<void> {
  try {
    await Promise.race([
      browser.runtime.sendMessage(raw),
      new Promise<void>((resolve) => setTimeout(resolve, TELL_TIMEOUT_MS)),
    ]);
  } catch {
    // Background asleep or restarting: progress is best-effort.
  }
}

/** Handle one command from the background; returns the reply (or undefined). */
function handleCommand(raw: unknown): Promise<unknown> | undefined {
  // -- sync run --
  const run = SyncRunCommandSchema.safeParse(raw);
  if (run.success) {
    if (runIsLive()) {
      return Promise.resolve({ accepted: false, reason: 'a sync is already running in this LMS tab' });
    }
    runInFlight = true;
    runStartedAt = Date.now();
    void runSync({
      runId: run.data.runId,
      delayMs: run.data.delayMs,
      maxAnnouncementBodies: run.data.maxAnnouncementBodies,
      onProgress: (progress) => {
        const msg = SyncProgressMessageSchema.parse({ type: SYNC_PROGRESS, runId: run.data.runId, progress });
        void tell(msg);
      },
      onCourse: (course) => {
        const msg = SyncCourseMessageSchema.parse({ type: SYNC_COURSE, runId: run.data.runId, course });
        void tell(msg);
      },
    })
      .then((result) => {
        const msg = SyncFinishedMessageSchema.parse({
          type: SYNC_FINISHED,
          runId: run.data.runId,
          outcome: result.outcome,
          finishedAt: result.finishedAt,
          courses: result.courses,
          message: result.message,
        });
        void tell(msg);
      })
      .catch((err) => {
        const msg = SyncFinishedMessageSchema.safeParse({
          type: SYNC_FINISHED,
          runId: run.data.runId,
          outcome: 'error',
          finishedAt: new Date().toISOString(),
          courses: [],
          message: String((err as Error)?.message ?? err),
        });
        if (msg.success) void tell(msg.data);
      })
      .finally(() => {
        runInFlight = false;
      });
    return Promise.resolve({ accepted: true } satisfies Ack);
  }

  // -- liveness ping --
  if (SyncPingCommandSchema.safeParse(raw).success) {
    return Promise.resolve({ running: runIsLive() } satisfies PingReply);
  }

  // -- lectures fetch --
  const lectures = LecturesRunSchema.safeParse(raw);
  if (lectures.success) {
    return runLectures(lectures.data.courseCode)
      .then((payload) => LecturesPayloadSchema.parse(payload))
      .catch((err) => {
        if (err instanceof SignInRequiredError) {
          return LecturesPayloadSchema.parse({
            courseCode: lectures.data.courseCode,
            ok: false,
            error: err.message,
          });
        }
        return LecturesPayloadSchema.parse({
          courseCode: lectures.data.courseCode,
          ok: false,
          error: String((err as Error)?.message ?? err),
        });
      });
  }

  // -- debug capture export --
  const capture = DebugCaptureRunSchema.safeParse(raw);
  if (capture.success) {
    const result = exportDebugCapture(capture.data.courseCode);
    const response =
      'error' in result
        ? { error: result.error }
        : result.ok
          ? { html: result.html }
          : { error: `Sanitization audit failed, export refused: ${result.findings.join('; ')}` };
    return Promise.resolve(DebugCaptureResponseSchema.parse(response));
  }
  return undefined;
}

/** Register the tab and start listening; safe to call once per injection. */
export function initSyncClient(ctx: ContentScriptContext): void {
  if (initialized) return;
  initialized = true;

  const ready = ContentReadyMessageSchema.parse({
    type: CONTENT_READY,
    pathname: location.pathname,
  });
  void tell(ready);

  browser.runtime.onMessage.addListener((raw: unknown) => handleCommand(raw));

  ctx.onInvalidated(() => {
    initialized = false;
    runInFlight = false;
  });
}
