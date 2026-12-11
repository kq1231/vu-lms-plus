/**
 * Sync status for the dashboard (M3 d): reads the background-persisted
 * `syncState` record (zod-validated) and subscribes to storage changes, so
 * progress updates stream in while the background coordinates the run.
 * Also exposes the dashboard-side actions (all of them talk to the
 * background only — the dashboard never touches the LMS).
 */
import { useCallback, useSyncExternalStore } from 'react';
import { browser } from 'wxt/browser';

import { IDLE_STATE, SyncStateSchema, type SyncState } from '@/core/sync/status';
import { DEBUG_CAPTURE_REQUEST, LECTURES_REQUEST, SYNC_REQUEST } from '@/core/sync/protocol';
import type { DebugCaptureResponse } from '@/core/sync/protocol';

let current: SyncState = IDLE_STATE;
let started = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

async function refresh(): Promise<void> {
  try {
    const stored = await browser.storage.local.get('syncState');
    const parsed = SyncStateSchema.safeParse(stored['syncState']);
    current = parsed.success ? parsed.data : IDLE_STATE;
  } catch {
    current = IDLE_STATE;
  }
  emit();
}

function ensureStarted(): void {
  if (started) return;
  started = true;
  void refresh();
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !('syncState' in changes)) return;
    const parsed = SyncStateSchema.safeParse(changes['syncState']?.newValue);
    if (parsed.success) {
      current = parsed.data;
      emit();
    }
  });
}

function subscribe(listener: () => void): () => void {
  ensureStarted();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The persisted sync status (idle/running/done/signin-required/error). */
export function useSyncStatus(): SyncState {
  useSyncExternalStore(subscribe, () => current);
  return current;
}

export interface SyncActions {
  /** Ask the background to start a sync; resolves to whether it started. */
  startSync(): Promise<{ started: boolean; reason?: string }>;
  /** Open (or focus) the LMS so the student can sign in. */
  openLms(): Promise<void>;
  /** Download the sanitized debug capture of one course's failing page. */
  exportDebugCapture(courseCode: string): Promise<string | null>;
  /** Load lectures for one course (on demand, cached 12 h in the background). */
  loadLectures(courseCode: string): Promise<{ ok: boolean; cached?: boolean; error?: string }>;
}

function downloadHtml(courseCode: string, html: string): void {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `vlp-debug-${courseCode}-${stamp}.html`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5_000);
}

export function useSyncActions(): SyncActions {
  const startSync = useCallback(async () => {
    const response = (await browser.runtime.sendMessage({ type: SYNC_REQUEST }).catch(() => undefined)) as
      | { started?: boolean; reason?: string }
      | undefined;
    return { started: response?.started === true, reason: response?.reason };
  }, []);

  const openLms = useCallback(async () => {
    await browser.runtime.sendMessage({ type: 'vlp/open-lms' }).catch(() => undefined);
  }, []);

  const exportDebugCapture = useCallback(async (courseCode: string) => {
    const response = (await browser.runtime
      .sendMessage({ type: DEBUG_CAPTURE_REQUEST, courseCode })
      .catch(() => undefined)) as DebugCaptureResponse | undefined;
    if (!response || response.error || !response.html) return response?.error ?? null;
    downloadHtml(courseCode, response.html);
    return null;
  }, []);

  const loadLectures = useCallback(async (courseCode: string) => {
    const response = (await browser.runtime
      .sendMessage({ type: LECTURES_REQUEST, courseCode })
      .catch(() => undefined)) as { ok?: boolean; cached?: boolean; error?: string } | undefined;
    return {
      ok: response?.ok === true,
      cached: response?.cached,
      error: response?.error ?? (response === undefined ? 'The background worker is unavailable.' : undefined),
    };
  }, []);

  return { startSync, openLms, exportDebugCapture, loadLectures };
}
