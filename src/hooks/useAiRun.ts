/**
 * The AI run, for every dashboard page: the background-persisted `aiRun`
 * record (core/llm/run), kept live through storage.onChanged. Because the
 * run lives in storage, "Process with AI" shows the same progress on any
 * page and after navigating away and back, and the activity window can be
 * reopened anywhere to watch the model stream.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { browser } from 'wxt/browser';

import { LLM_PROCESS, LLM_SEND, LLM_STOP, LlmSendMessageSchema, type LlmProcessResponse } from '@/core/llm/schema';
import {
  AI_RUN_KEY,
  AiRunStateSchema,
  aiRunStale,
  formatAiLog,
  type AiFailure,
  type AiRunState,
} from '@/core/llm/run';
import { listAnnouncements } from '@/data/repos';

/** Shown instead of a run that went silent long enough to be given up on. */
const SILENT_MESSAGE = 'AI processing stopped unexpectedly (the extension was reloaded or closed). Start it again.';

export interface AiRunView {
  state: AiRunState | null;
  /** Null until anything was ever run. */
  running: boolean;
}

let stored: AiRunState | null = null;
let view: AiRunView = { state: null, running: false };
let liveOpen = false;
let started = false;
let staleTimer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function compute(): void {
  const state = stored;
  const silent = state !== null && aiRunStale(state, new Date());
  view = {
    state:
      state === null
        ? null
        : silent
          ? { ...state, status: 'error', error: SILENT_MESSAGE }
          : state,
    running: state !== null && !silent && state.status === 'running',
  };
}

function emit(): void {
  for (const listener of listeners) listener();
}

function setStored(next: AiRunState | null): void {
  stored = next;
  if (staleTimer) clearInterval(staleTimer);
  staleTimer = undefined;
  // "Silent" only appears with time: re-check while a run is going.
  if (stored?.status === 'running') {
    staleTimer = setInterval(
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

function ensureStarted(): void {
  if (started) return;
  started = true;
  void browser.storage.local
    .get(AI_RUN_KEY)
    .then(
      (result) => setStored(AiRunStateSchema.safeParse(result[AI_RUN_KEY]).data ?? null),
      () => setStored(null),
    );
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !(AI_RUN_KEY in changes)) return;
    setStored(AiRunStateSchema.safeParse(changes[AI_RUN_KEY]?.newValue).data ?? null);
  });
}

function subscribe(listener: () => void): () => void {
  ensureStarted();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getView = () => view;
const getLiveOpen = () => liveOpen;

/** The last or current AI run: its status, counts and streamed log. */
export function useAiRun(): AiRunView {
  useSyncExternalStore(subscribe, getView);
  return view;
}

/** Whether the activity window is open. It lives outside the routes, so it stays open across pages. */
export function useAiLiveOpen(): boolean {
  useSyncExternalStore(subscribe, getLiveOpen);
  return liveOpen;
}

export function setAiLiveOpen(open: boolean): void {
  liveOpen = open;
  for (const listener of listeners) listener();
}

function downloadText(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5_000);
}

/** Failures straight from the DB: the announcements still marked failed, with their reasons. */
async function currentFailures(): Promise<AiFailure[]> {
  const announcements = await listAnnouncements();
  return announcements
    .filter((a) => a.state === 'failed')
    .map((a) => ({ courseCode: a.courseCode, title: a.title, error: a.aiError }));
}

export interface AiActions {
  /** Start a run and open the activity window; the reply is not awaited for progress (the stored run is). */
  start(): Promise<void>;
  /** Download the run log (steps, streamed text, tool calls, errors) plus every failed announcement. */
  downloadLog(): Promise<void>;
  /** Stop the running run: aborts the model call; announcements keep their state. */
  stop(): Promise<void>;
  /** Send a message: applied to the running run's next reply, or starts a run on the previous announcements. */
  send(text: string): Promise<void>;
}

export function useAiActions(): AiActions {
  const start = useCallback(async () => {
    setAiLiveOpen(true);
    const response = (await browser.runtime
      .sendMessage({ type: LLM_PROCESS })
      .catch(() => undefined)) as LlmProcessResponse | undefined;
    // A refused start is said out loud: the window alone would look idle.
    if (!response) toast.error('AI processing did not start', { description: 'The background worker did not answer.' });
    else if (!response.ok && response.processed === 0 && response.failed === 0) {
      toast.error('AI processing did not start', { description: response.error });
    }
  }, []);

  const downloadLog = useCallback(async () => {
    const failures = await currentFailures().catch(() => [] as AiFailure[]);
    const empty: AiRunState = {
      status: 'done',
      startedAt: '',
      updatedAt: '',
      total: 0,
      processed: 0,
      failed: 0,
      ids: [],
      log: [],
    };
    const text = formatAiLog(stored ?? { ...empty, log: [{ at: '', kind: 'step', text: 'No AI run yet.' }] }, failures);
    downloadText(`vlp-ai-log-${new Date().toISOString().replace(/[:.]/g, '-')}.txt`, text);
  }, []);

  const stop = useCallback(async () => {
    await browser.runtime.sendMessage({ type: LLM_STOP }).catch(() => undefined);
  }, []);

  const send = useCallback(async (text: string) => {
    const message = LlmSendMessageSchema.safeParse({ type: LLM_SEND, text });
    if (!message.success) {
      toast.error('Message not sent', { description: 'It is empty or longer than 4 000 characters.' });
      return;
    }
    const response = (await browser.runtime
      .sendMessage(message.data)
      .catch(() => undefined)) as { sent?: string } | undefined;
    if (!response?.sent) toast.error('Message not sent', { description: 'The background worker did not answer.' });
  }, []);

  return { start, downloadLog, stop, send };
}
