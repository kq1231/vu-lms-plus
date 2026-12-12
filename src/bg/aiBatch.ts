/**
 * One turn of an announcement run (src/bg/llmProcess owns the run): askReport
 * sends every announcement in one request (streamed) and validates the reply
 * with zod (one retry); saveReport stores a summary per announcement plus any
 * tracked events as items.
 */
import {
  LLM_BODY_LIMIT,
  LLM_TOOL_DESCRIPTION,
  LLM_TOOL_NAME,
  LlmBatchResultSchema,
  type LlmBatchResult,
  LlmToolInputJsonSchema,
  extractJson,
} from '@/core/llm/schema';
import { endOfDay, formatIsoLocal, parseLmsDateTime } from '@/core/dates';
import { buildFollowUpPrompt, buildRetryPrompt, buildUserPrompt, type PromptAnnouncement } from '@/llm/prompt';
import { callLlmStreamed } from '@/llm/call';
import type { LlmStreamEvent } from '@/llm/providers';
import { itemIdFor, normalizeTitle, type Announcement, type LlmConfig } from '@/core/schemas';
import { mergeParsedItems } from '@/core/sync/rules';
import type { ParsedItem } from '@/core/parsers/models';
import type { AiRunWriter } from './aiRunWriter';
import { db } from '@/data/db';

/** "2026-12-15" (or any parseable date) as local end-of-day ISO; null when absent or unusable. */
export function dateToIsoOrNull(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = parseLmsDateTime(value) ?? (Number.isNaN(Date.parse(value)) ? null : new Date(value));
  return parsed ? formatIsoLocal(endOfDay(parsed)) : null;
}

function firstHttpLink(links: Array<{ href: string; text: string }> | undefined): string | undefined {
  return links?.find((link) => /^https?:\/\//i.test(link.href))?.href;
}

/** One tracked event becomes an Item; the next sync merges it with the LMS version. */
export function itemFromEvent(announcement: Announcement, event: { kind: 'quiz' | 'assignment' | 'gdb' | 'exam' | 'session' | 'notice' | 'lecture' | 'lab'; title: string; start_date: string | null; end_date: string | null; link: string | null }): ParsedItem & { link?: string } {
  const start = dateToIsoOrNull(event.start_date);
  return {
    courseCode: announcement.courseCode,
    type: event.kind,
    title: event.title,
    normalizedTitle: normalizeTitle(event.title),
    startDate: start ?? undefined,
    dueDate: dateToIsoOrNull(event.end_date) ?? start ?? announcement.postedDate,
    status: 'todo',
    link: (event.link && /^https?:\/\//i.test(event.link) ? event.link : undefined) ?? firstHttpLink(announcement.links),
  };
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Feed one streamed piece of the reply into the run's log. */
function logStreamEvent(writer: AiRunWriter, event: LlmStreamEvent): void {
  if (event.type === 'text') {
    if (event.delta) writer.log('text', event.delta);
  } else if (event.phase === 'start') {
    // A new tool call always starts a new entry, whatever came before.
    writer.log('tool', '', true);
  } else if (event.delta) {
    writer.log('tool', event.delta);
  }
}

export type ReportOutcome =
  | { ok: true; report: LlmBatchResult }
  | { ok: false; error: string; stopped: boolean };

/**
 * One turn: ask the model for a report on every announcement (streamed,
 * validated, retried once). `previous` with `instruction` makes it a follow-up
 * to an earlier report; `signal` lets the student stop mid-stream.
 */
export async function askReport(
  config: LlmConfig,
  batch: Announcement[],
  writer: AiRunWriter,
  options: { instruction?: string; previous?: LlmBatchResult; signal?: AbortSignal } = {},
): Promise<ReportOutcome> {
  const promptAnnouncements: PromptAnnouncement[] = batch.map((a) => ({
    id: a.id,
    courseCode: a.courseCode,
    title: a.title,
    postedDate: a.postedDate,
    body: a.body.slice(0, LLM_BODY_LIMIT),
  }));
  const tool = { name: LLM_TOOL_NAME, description: LLM_TOOL_DESCRIPTION, inputSchema: LlmToolInputJsonSchema };
  const { instruction, previous, signal } = options;
  const failed = (error: string): ReportOutcome => ({ ok: false, error, stopped: signal?.aborted === true });

  let prompt = previous && instruction
    ? buildFollowUpPrompt(promptAnnouncements, previous, instruction)
    : buildUserPrompt(promptAnnouncements, instruction);
  // One result per announcement. The budget has no ceiling: a cut-off reply
  // would fail validation for every announcement at once.
  const maxTokens = Math.max(8000, batch.length * 600);
  const call = (): Promise<{ text: string; toolInput: unknown }> =>
    callLlmStreamed(config, prompt, tool, (event) => logStreamEvent(writer, event), maxTokens, signal);

  let reply: { text: string; toolInput: unknown };
  try {
    reply = await call();
  } catch (error) {
    return failed(describe(error));
  }
  // Prefer the tool call's arguments; fall back to JSON in the text.
  const payloadOf = (value: { text: string; toolInput: unknown }) =>
    value.toolInput !== null && value.toolInput !== undefined ? value.toolInput : extractJson(value.text);
  let parsed = LlmBatchResultSchema.safeParse(payloadOf(reply));
  if (!parsed.success) {
    const problem = parsed.error.message.slice(0, 500);
    writer.log('step', `The reply did not validate (${problem}). Asking once more.`);
    prompt = buildRetryPrompt(prompt, problem);
    try {
      reply = await call();
    } catch (error) {
      return failed(describe(error));
    }
    parsed = LlmBatchResultSchema.safeParse(payloadOf(reply));
    if (!parsed.success) {
      return failed(`The AI reply was not valid, even after one retry: ${parsed.error.message.slice(0, 300)}`);
    }
  }
  if (batch.some((a) => !parsed.data!.results.some((entry) => entry.id === a.id))) {
    return failed('The AI reply did not cover every announcement.');
  }
  return { ok: true, report: parsed.data! };
}

/** Save a validated report: a summary per announcement, tracked events as items. Throws when the DB does. */
export async function saveReport(batch: Announcement[], report: LlmBatchResult): Promise<void> {
  const now = new Date();
  await db.transaction('rw', db.announcements, db.items, async () => {
    for (const announcement of batch) {
      const result = report.results.find((entry) => entry.id === announcement.id)!;
      // Clear a previous failure by rewriting the row without aiError.
      const { aiError: _previousError, ...rest } = announcement;
      void _previousError;
      await db.announcements.put({
        ...rest,
        summary: result.summary,
        importance: result.importance,
        state: 'processed',
        processedAt: now.toISOString(),
      });
      const tracked = result.events.filter((event) => event.track);
      if (tracked.length === 0) continue;
      const existing = await db.items.where('courseCode').equals(announcement.courseCode).toArray();
      const incoming = tracked.map((event) => itemFromEvent(announcement, event));
      // Parsed items carry no link; it is applied to the merged items below.
      const linkFor = new Map(incoming.map((item) => [itemIdFor(item.courseCode, item.type, item.normalizedTitle), item.link]));
      const merged = mergeParsedItems(existing, incoming, now);
      await db.items.bulkPut(
        merged.items.map((item) => {
          const link = linkFor.get(item.id);
          return link ? { ...item, link } : item;
        }),
      );
    }
  });
}
