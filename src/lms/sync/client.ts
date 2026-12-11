/**
 * Content-script side of the sync engine (M3): registers this LMS tab with
 * the background, answers the background's commands (sync run, lectures
 * fetch, debug capture) and streams progress/results back. Also exposes a
 * tiny local event emitter so the floating panel can show live progress
 * without going through the background.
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
  SyncCourseMessageSchema,
  SyncFinishedMessageSchema,
  SyncProgressMessageSchema,
  SyncRunCommandSchema,
} from '@/core/sync/protocol';
import type { Ack } from '@/core/sync/protocol';
import { runSync } from './engine';
import { runLectures } from './lectures';
import { exportDebugCapture } from './debug-capture';
import { SignInRequiredError } from './fetcher';

export type SyncUiStatus = 'idle' | 'running' | 'done' | 'signin-required' | 'error';

export interface SyncUiEvent {
  status: SyncUiStatus;
  progress?: { current: number; total: number; courseCode?: string };
  message?: string;
}

const localListeners = new Set<(event: SyncUiEvent) => void>();
let lastEvent: SyncUiEvent = { status: 'idle' };
let runInFlight = false;
let initialized = false;

function emit(event: SyncUiEvent): void {
  lastEvent = event;
  for (const listener of localListeners) listener(event);
}

/** Subscribe to local sync events (floating panel). Fires with the last one. */
export function onSyncUiEvent(listener: (event: SyncUiEvent) => void): () => void {
  localListeners.add(listener);
  listener(lastEvent);
  return () => localListeners.delete(listener);
}

async function tell(raw: unknown): Promise<void> {
  try {
    await browser.runtime.sendMessage(raw);
  } catch {
    // Background asleep or restarting: progress is best-effort.
  }
}

/** Handle one command from the background; returns the reply (or undefined). */
function handleCommand(raw: unknown): Promise<unknown> | undefined {
  // -- sync run --
  const run = SyncRunCommandSchema.safeParse(raw);
  if (run.success) {
    if (runInFlight) {
      return Promise.resolve({ accepted: false, reason: 'a sync is already running in this tab' });
    }
    runInFlight = true;
    emit({ status: 'running', progress: { current: 0, total: 0 } });
    void runSync({
      runId: run.data.runId,
      delayMs: run.data.delayMs,
      maxAnnouncementBodies: run.data.maxAnnouncementBodies,
      onProgress: (progress) => {
        emit({ status: 'running', progress });
        const msg = SyncProgressMessageSchema.parse({ type: SYNC_PROGRESS, runId: run.data.runId, progress });
        void tell(msg);
      },
      onCourse: (course) => {
        const msg = SyncCourseMessageSchema.parse({ type: SYNC_COURSE, runId: run.data.runId, course });
        void tell(msg);
      },
    })
      .then(async (result) => {
        const msg = SyncFinishedMessageSchema.parse({
          type: SYNC_FINISHED,
          runId: run.data.runId,
          outcome: result.outcome,
          finishedAt: result.finishedAt,
          courses: result.courses,
          message: result.message,
        });
        await tell(msg);
        emit({
          status: result.outcome === 'done' ? 'done' : result.outcome,
          message: result.message,
        });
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
        emit({ status: 'error', message: String((err as Error)?.message ?? err) });
      })
      .finally(() => {
        runInFlight = false;
      });
    return Promise.resolve({ accepted: true } satisfies Ack);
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
    localListeners.clear();
    runInFlight = false;
  });
}
