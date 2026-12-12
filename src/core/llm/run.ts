/**
 * The record of one "Process with AI" run (KEEP 5), persisted by the
 * background under the `aiRun` storage key and read live by the dashboard:
 * is a run going, how far along, and what the model did (its steps, streamed
 * text, tool calls and errors). Pure zod + pure helpers. Because it is in
 * storage and not in a component, the button and the live window show the
 * same run on every page and after navigating away and back.
 */
import { z } from 'zod';

import { LLM_TOOL_NAME } from './schema';

export const AI_RUN_KEY = 'aiRun';

export const AiLogKindSchema = z.enum(['step', 'user', 'text', 'tool', 'error', 'ok']);
export type AiLogKind = z.infer<typeof AiLogKindSchema>;

export const AiLogEntrySchema = z.object({
  /** ISO time of the first character of this entry. */
  at: z.string(),
  kind: AiLogKindSchema,
  text: z.string(),
});
export type AiLogEntry = z.infer<typeof AiLogEntrySchema>;

export const AiRunStateSchema = z.object({
  status: z.enum(['running', 'done', 'error']),
  startedAt: z.string(),
  /** Last time anything happened; a running state that stops updating is a dead run. */
  updatedAt: z.string(),
  finishedAt: z.string().optional(),
  /** Announcements this run set out to process. */
  total: z.number().int().nonnegative(),
  processed: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  /** The error the run stopped on. */
  error: z.string().optional(),
  /** Ids of the announcements this run is about; a message sent later reworks these. */
  ids: z.array(z.string()).default([]),
  log: z.array(AiLogEntrySchema).default([]),
});
export type AiRunState = z.infer<typeof AiRunStateSchema>;

/** The log stays small enough for one storage record. */
export const AI_LOG_MAX_ENTRIES = 300;
export const AI_LOG_MAX_CHARS = 6000;
/** A running state with no update for this long is treated as dead (the worker was stopped). */
export const AI_STALE_MS = 3 * 60_000;

/** The error returned when a second start is refused while a run is going. */
export const AI_ALREADY_RUNNING = 'AI processing is already running. Its progress is shown in the activity window.';
/** The run's error once the student pressed Stop. */
export const AI_STOPPED = 'Stopped by you.';

export function appendAiLog(log: AiLogEntry[], entry: AiLogEntry): AiLogEntry[] {
  const last = log.at(-1);
  // Streamed text and tool arguments are one growing entry, not thousands.
  if (last && last.kind === entry.kind && (entry.kind === 'text' || entry.kind === 'tool')) {
    return [...log.slice(0, -1), { ...last, text: (last.text + entry.text).slice(-AI_LOG_MAX_CHARS) }];
  }
  return [...log, { ...entry, text: entry.text.slice(0, AI_LOG_MAX_CHARS) }].slice(-AI_LOG_MAX_ENTRIES);
}

export function aiRunStale(state: AiRunState, now: Date): boolean {
  if (state.status !== 'running') return false;
  const at = Date.parse(state.updatedAt);
  return Number.isFinite(at) && now.getTime() - at > AI_STALE_MS;
}

export interface AiFailure {
  courseCode: string;
  title: string;
  error: string | undefined;
}

function clock(iso: string): string {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? iso : at.toLocaleTimeString();
}

/** Heading of the run for the window and the downloaded log. */
export function aiRunHeading(state: AiRunState): string {
  const counts = `${state.processed} of ${state.total} processed, ${state.failed} not saved`;
  switch (state.status) {
    case 'running':
      return `Running — ${counts}`;
    case 'done':
      return `Finished — ${counts}`;
    default:
      return `Stopped — ${counts}${state.error ? `: ${state.error}` : ''}`;
  }
}

/** The run as plain text, for "Download log" (no announcement bodies, only titles). */
export function formatAiLog(state: AiRunState, failures: AiFailure[]): string {
  const lines = [
    'VU LMS Plus — AI processing log',
    `Status:   ${aiRunHeading(state)}`,
    `Started:  ${state.startedAt}`,
    state.finishedAt ? `Finished: ${state.finishedAt}` : '',
    '',
  ];
  if (failures.length > 0) {
    lines.push('Announcements not saved:');
    for (const failure of failures) {
      lines.push(`- [${failure.courseCode}] ${failure.title}`, `  ${failure.error ?? 'no error recorded'}`);
    }
    lines.push('');
  }
  lines.push('Activity:');
  for (const entry of state.log) {
    const label =
      entry.kind === 'tool'
        ? `${LLM_TOOL_NAME} arguments`
        : entry.kind === 'text'
          ? 'model text'
          : entry.kind === 'user'
            ? 'student message'
            : entry.kind;
    lines.push(`[${clock(entry.at)}] ${label}:`, entry.text || '(started)', '');
  }
  return lines.filter((line, index, all) => !(line === '' && all[index - 1] === '')).join('\n');
}
