/**
 * Background service worker (M3 c): coordination only — it never talks to
 * the LMS itself. It finds the live LMS tab the content script registered
 * (or opens one), starts/coordinates read-only syncs, applies results to
 * Dexie (src/bg/syncWriter), persists the sync status model, and owns the
 * toolbar badge. Dashboard/popup/skin UI never touch the LMS: they ask this
 * worker and read the DB.
 *
 * Permissions stay minimal: `storage` only. tabs.create/tabs.sendMessage
 * need no permission; the auto-sync throttle uses storage timestamps, so no
 * alarms permission either (see DECISIONS.md).
 */
import { browser, type Browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';

import {
  CONTENT_READY,
  ContentReadyMessageSchema,
  DEBUG_CAPTURE_REQUEST,
  DebugCaptureRequestSchema,
  DebugCaptureResponseSchema,
  LECTURES_REQUEST,
  LecturesRequestSchema,
  OPEN_LMS,
  OPEN_LMS_PAGE,
  OpenLmsMessageSchema,
  OpenLmsPageMessageSchema,
  SYNC_COURSE,
  SYNC_FINISHED,
  SYNC_PROGRESS,
  SYNC_REQUEST,
  SyncCourseMessageSchema,
  SyncFinishedMessageSchema,
  SyncProgressMessageSchema,
  SyncRequestMessageSchema,
} from '@/core/sync/protocol';
import { onSyncCourse, onContentReady, onSyncFinished, onSyncProgress, runLecturesRequest, startSync } from '@/bg/syncRunner';
import { registerLmsTab } from '@/bg/lmsTabs';
import { openLmsPage, openLmsTab, sendToAnyLmsTab } from '@/bg/ipc';
import { processNewAnnouncements, sendAiMessage, stopAiRun } from '@/bg/llmProcess';
import { LLM_PROCESS, LLM_SEND, LLM_STOP, LlmSendMessageSchema } from '@/core/llm/schema';
import { updateBadge } from '@/bg/badge';

/** Dispatch one runtime message; replies where a reply is expected. */
async function handleMessage(raw: unknown, sender: Browser.runtime.MessageSender): Promise<unknown> {
  if (typeof raw !== 'object' || raw === null || typeof (raw as { type?: unknown }).type !== 'string') {
    return undefined;
  }
  switch ((raw as { type: string }).type) {
    case CONTENT_READY: {
      if (ContentReadyMessageSchema.safeParse(raw).success) {
        await registerLmsTab(raw, sender.tab?.id, sender.origin);
        await onContentReady(raw, sender.tab?.id);
        return { ok: true };
      }
      return undefined;
    }
    case SYNC_REQUEST: {
      if (!SyncRequestMessageSchema.safeParse(raw).success) return { started: false, reason: 'malformed' };
      const result = await startSync('manual');
      return { started: result.started, reason: result.reason };
    }
    case SYNC_PROGRESS: {
      if (SyncProgressMessageSchema.safeParse(raw).success) await onSyncProgress(raw);
      return undefined;
    }
    case SYNC_COURSE: {
      if (SyncCourseMessageSchema.safeParse(raw).success) await onSyncCourse(raw);
      return undefined;
    }
    case SYNC_FINISHED: {
      if (SyncFinishedMessageSchema.safeParse(raw).success) await onSyncFinished(raw);
      return undefined;
    }
    case OPEN_LMS: {
      if (!OpenLmsMessageSchema.safeParse(raw).success) return { ok: false };
      const tabId = await openLmsTab();
      return { ok: tabId !== null };
    }
    // Announcement AI processing: only ever on the student's click.
    case LLM_PROCESS:
      return processNewAnnouncements();
    case LLM_STOP:
      return { ok: stopAiRun() };
    case LLM_SEND:
      if (!LlmSendMessageSchema.safeParse(raw).success) return { sent: 'ignored' as const };
      return { sent: sendAiMessage(LlmSendMessageSchema.parse(raw).text) };
    case OPEN_LMS_PAGE: {
      const request = OpenLmsPageMessageSchema.safeParse(raw);
      if (!request.success) return { ok: false };
      return openLmsPage(request.data.courseCode, request.data.kind);
    }
    case DEBUG_CAPTURE_REQUEST: {
      const request = DebugCaptureRequestSchema.safeParse(raw);
      if (!request.success) return { error: 'malformed request' };
      const command = { type: 'vlp/debug-capture-run', courseCode: request.data.courseCode };
      const target = await sendToAnyLmsTab(command);
      if (!target) return DebugCaptureResponseSchema.parse({ error: 'No LMS tab is open.' });
      return DebugCaptureResponseSchema.parse(target.reply ?? { error: 'The LMS tab did not answer.' });
    }
    case LECTURES_REQUEST: {
      const request = LecturesRequestSchema.safeParse(raw);
      if (!request.success) return { ok: false, error: 'malformed request' };
      return runLecturesRequest(request.data.courseCode);
    }
    default:
      return undefined;
  }
}

export default defineBackground({
  main() {
    browser.runtime.onMessage.addListener((raw: unknown, sender) => {
      // Errors are logged, never thrown into the sender's promise.
      return handleMessage(raw, sender).catch((err) => {
        console.warn('[vlp] message handler failed', err);
        return undefined;
      });
    });

    // First paint of the badge when the worker wakes up.
    void updateBadge();
  },
});
