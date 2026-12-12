/**
 * Announcement AI processing (KEEP 5), run by the background ONLY when the
 * student clicks "Process with AI". ALL pending announcements go to the
 * provider chosen in Settings in ONE call (fastest: one round trip); the
 * reply is streamed (so the live window can show it), validated with zod and
 * retried once. An announcement is marked processed only after its result is
 * saved, and "failed" with the reason (`aiError`) when the call failed.
 *
 * The student stays in charge from the activity window: Stop aborts the
 * model call (nothing is marked failed), and a typed message is applied to
 * the next reply — queued while a call is going, or the start of a new run
 * when idle (then it reworks the previous run's announcements).
 *
 * Everything the run does is appended to the persisted `aiRun` record
 * (core/llm/run) through src/bg/aiRunWriter: progress, the model's text and
 * tool calls, every error. One run at a time; a second start while one is
 * going is refused.
 */
import { browser } from 'wxt/browser';

import {
  AI_ALREADY_RUNNING,
  AI_RUN_KEY,
  AI_STOPPED,
  AI_LOG_MAX_CHARS,
  AiRunStateSchema,
  aiRunStale,
  type AiRunState,
} from '@/core/llm/run';
import type { LlmBatchResult, LlmProcessResponse } from '@/core/llm/schema';
import { SettingsSchema, type Announcement } from '@/core/schemas';
import { AiRunWriter } from './aiRunWriter';
import { askReport, saveReport } from './aiBatch';
import { db } from '@/data/db';


async function readAiRun(): Promise<AiRunState | null> {
  try {
    const stored = await browser.storage.local.get(AI_RUN_KEY);
    const parsed = AiRunStateSchema.safeParse(stored[AI_RUN_KEY]);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

interface ActiveRun {
  abort: AbortController;
  /** Messages typed while a call is going; each starts one more turn. */
  inbox: string[];
  writer: AiRunWriter;
}

let active: ActiveRun | null = null;

/** Stop the running run (the activity window's Stop button). False when none is going. */
export function stopAiRun(): boolean {
  if (!active) return false;
  active.abort.abort();
  return true;
}

/** A message typed in the activity window: queued for the running run, or starts one. */
export function sendAiMessage(text: string): 'ignored' | 'queued' | 'started' {
  const message = text.trim();
  if (!message) return 'ignored';
  if (active) {
    active.inbox.push(message);
    active.writer.log('user', message);
    active.writer.log('step', 'Message received; it is applied to the next reply.');
    return 'queued';
  }
  void processNewAnnouncements(() => new Date(), message).catch(() => undefined);
  return 'started';
}

/**
 * Process every new (or previously failed) announcement in one call. With an
 * `instruction` and nothing pending, the previous run's announcements are
 * reworked instead.
 */
export async function processNewAnnouncements(
  now: () => Date = () => new Date(),
  instruction = '',
): Promise<LlmProcessResponse> {
  if (active) return { ok: false, processed: 0, failed: 0, error: AI_ALREADY_RUNNING };
  const previous = await readAiRun();
  // A run the worker no longer owns (it was stopped mid-run) may be replaced.
  if (previous?.status === 'running' && !aiRunStale(previous, now())) {
    return { ok: false, processed: 0, failed: 0, error: AI_ALREADY_RUNNING };
  }

  const writer = new AiRunWriter(now);
  // The student's message is echoed even when the run cannot start.
  if (instruction.trim()) writer.log('user', instruction.trim());
  const refuse = async (error: string): Promise<LlmProcessResponse> => {
    writer.log('error', error);
    writer.finish('error', error);
    await writer.flush();
    return { ok: false, processed: 0, failed: 0, error };
  };

  const stored = await browser.storage.local.get('settings');
  const settings = SettingsSchema.safeParse(stored['settings']);
  if (!settings.success) return refuse('Settings could not be read.');
  const config = settings.data.llm;
  if (!config.provider || !config.baseUrl || !config.model || !config.apiKey) {
    return refuse('Add your AI provider, base URL, model and API key in Settings first.');
  }
  let targets = await db.announcements
    .where('state')
    .anyOf('new', 'failed')
    .toArray();
  if (targets.length === 0 && instruction && previous) {
    targets = (await db.announcements.bulkGet(previous.ids)).filter((a): a is Announcement => a !== undefined);
  }
  if (targets.length === 0) {
    writer.patch({ total: 0, ids: [] });
    writer.log(
      'ok',
      instruction
        ? 'Nothing to rework: there is no earlier AI run to apply your message to.'
        : 'Nothing to process: every announcement already has a summary.',
    );
    writer.finish('done');
    await writer.flush();
    return { ok: true, processed: 0, failed: 0 };
  }

  const run: ActiveRun = { abort: new AbortController(), inbox: [], writer };
  active = run;
  try {
    writer.patch({ total: targets.length, ids: targets.map((a) => a.id) });
    writer.log(
      'step',
      `${instruction ? 'Reworking' : 'Sending all'} ${targets.length} announcement${targets.length === 1 ? '' : 's'} to ${config.model} in one call.`,
    );
    await writer.flush();

    // Turns until the model's report stands and no message is waiting.
    let report: LlmBatchResult | undefined;
    let lastError = '';
    let stopped = false;
    let instructionForTurn: string | undefined = instruction || undefined;
    while (true) {
      const outcome = await askReport(config, targets, writer, {
        instruction: instructionForTurn,
        previous: report,
        signal: run.abort.signal,
      });
      if (!outcome.ok) {
        ({ error: lastError, stopped } = outcome);
        writer.log('error', stopped ? AI_STOPPED : `Not saved: ${lastError}`);
      } else {
        try {
          await saveReport(targets, outcome.report);
          report = outcome.report;
          lastError = '';
          writer.log(
            'ok',
            `Saved ${targets.length}: ` +
              outcome.report.results
                .map((entry) => `${targets.find((a) => a.id === entry.id)?.title ?? entry.id} (${entry.importance})`)
                .join('; '),
          );
        } catch (error) {
          lastError = `The result could not be saved: ${String(error)}`;
          writer.log('error', `Not saved: ${lastError}`);
        }
      }
      if (stopped) break;
      const next = run.inbox.splice(0).join('\n');
      if (!next) break;
      instructionForTurn = next;
    }

    const failed = stopped ? 0 : report ? 0 : targets.length;
    if (failed > 0) {
      await db.announcements.bulkUpdate(
        targets.map((a) => ({ key: a.id, changes: { state: 'failed' as const, aiError: lastError } })),
      );
    }
    // Stopped: every announcement keeps the state it had, so "Process" simply resumes.
    writer.patch({ processed: report ? targets.length : 0, failed });
    writer.finish(stopped ? 'error' : failed === 0 ? 'done' : 'error', stopped ? AI_STOPPED : lastError || undefined);
    await writer.flush();
    const processed = report ? targets.length : 0;
    return { ok: !stopped && failed === 0, processed, failed, error: stopped ? AI_STOPPED : lastError || undefined };
  } finally {
    active = null;
  }
}
