/**
 * Sync status for every extension page (dashboard, popup): reads the
 * background-persisted `syncState` record (zod-validated) and subscribes to
 * storage changes, so progress updates stream in while the background
 * coordinates the run. One module-level store: whichever page a sync button
 * is on, it shows the same run.
 * Also exposes the page-side actions (all of them talk to the background
 * only — these pages never touch the LMS).
 */
import { useCallback, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { browser } from 'wxt/browser';

import { IDLE_STATE, SyncStateSchema, isStaleRunning, type SyncState } from '@/core/sync/status';
import { DEBUG_CAPTURE_REQUEST, LECTURES_REQUEST, SYNC_REQUEST } from '@/core/sync/protocol';
import type { DebugCaptureResponse } from '@/core/sync/protocol';

/** What the pages show: the stored state, plus the "run went silent" case. */
export interface SyncView {
  state: SyncState;
  /** The stored state says running, but no update came for minutes (tab closed mid-run). */
  silent: boolean;
}

/** Shown instead of a run that went silent long enough to be given up on. */
const SILENT_MESSAGE = 'The sync stopped reporting (its LMS tab may have been closed). Start it again.';

let stored: SyncState = IDLE_STATE;
let view: SyncView = { state: stored, silent: false };
let started = false;
let silenceTimer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

/** The course whose debug capture is being downloaded right now, if any. */
let exporting: string | null = null;

function compute(): void {
  const silent = isStaleRunning(stored, new Date());
  view =
    silent && stored.status === 'running'
      ? {
          state: { status: 'error', at: stored.startedAt, message: SILENT_MESSAGE, courses: stored.courses },
          silent: true,
        }
      : { state: stored, silent: false };
}

function emit(): void {
  for (const listener of listeners) listener();
}

function setStored(next: SyncState): void {
  stored = next;
  // A running state only goes "silent" with time: re-check while it runs.
  if (silenceTimer) clearInterval(silenceTimer);
    silenceTimer = undefined;
  if (stored.status === 'running') {
    silenceTimer = setInterval(
      () => {
        compute();
        emit();
      },
      15_000,
    );
  }
  compute();
  emit();
}

async function refresh(): Promise<void> {
  try {
    const result = await browser.storage.local.get('syncState');
    setStored(SyncStateSchema.safeParse(result['syncState']).data ?? IDLE_STATE);
  } catch {
    setStored(IDLE_STATE);
  }
}

function ensureStarted(): void {
  if (started) return;
  started = true;
  void refresh();
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if ('syncState' in changes) setStored(SyncStateSchema.safeParse(changes['syncState']?.newValue).data ?? IDLE_STATE);
  });
}

function subscribe(listener: () => void): () => void {
  ensureStarted();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getView = () => view;
const getExporting = () => exporting;

/** The persisted sync status (idle/running/done/signin-required/error), shared by every page. */
export function useSyncStatus(): SyncView {
  useSyncExternalStore(subscribe, getView);
  return view;
}

export interface SyncActions {
  /** Ask the background to start a sync; resolves to whether it started (and why not). */
  startSync(): Promise<{ started: boolean; reason?: string }>;
  /** Open (or focus) the LMS so the student can sign in. */
  openLms(): Promise<void>;
  /** Download the sanitized debug capture of one course's failing page. */
  exportDebugCapture(courseCode: string): Promise<string | null>;
  /** Load lectures for one course (on demand, cached 12 h in the background). */
  loadLectures(courseCode: string): Promise<{ ok: boolean; cached?: boolean; error?: string }>;
}

/** The course whose debug capture is downloading now (its button shows a spinner), or null. */
export function useDebugCaptureBusy(): string | null {
  useSyncExternalStore(subscribe, getExporting);
  return exporting;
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
    const started = response?.started === true;
    // A refused or rerouted start is said out loud: the button alone would look dead.
    if (!started) toast.info('Sync not started', { description: response?.reason ?? 'The background worker did not answer.' });
    return { started, reason: response?.reason };
  }, []);

  const openLms = useCallback(async () => {
    await browser.runtime.sendMessage({ type: 'vlp/open-lms' }).catch(() => undefined);
  }, []);

  const exportDebugCapture = useCallback(async (courseCode: string) => {
    if (exporting) return 'A debug capture is already downloading.';
    exporting = courseCode;
    emit();
    try {
      const response = (await browser.runtime
        .sendMessage({ type: DEBUG_CAPTURE_REQUEST, courseCode })
        .catch(() => undefined)) as DebugCaptureResponse | undefined;
      const error = response?.error ?? (response?.html ? undefined : 'The LMS tab did not answer.');
      if (error || !response?.html) {
        toast.error(`Debug capture for ${courseCode} failed`, {
          description: `${error} The capture is kept only by the LMS tab that ran the sync, until that tab is reloaded.`,
        });
        return error ?? null;
      }
      downloadHtml(courseCode, response.html);
      toast.success(`Debug capture for ${courseCode} downloaded`);
      return null;
    } finally {
      exporting = null;
      emit();
    }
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
