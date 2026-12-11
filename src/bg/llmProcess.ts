/**
 * Announcement AI processing (KEEP 5), run by the background ONLY when the
 * student clicks "Process with AI". Announcements go to the provider chosen
 * in Settings, in batches; each reply is validated with zod and retried once.
 * An announcement is marked processed only after its result is saved.
 */
import { browser } from 'wxt/browser';

import {
  LLM_BATCH_SIZE,
  LLM_BODY_LIMIT,
  LLM_TOOL_DESCRIPTION,
  LLM_TOOL_NAME,
  LlmBatchResultSchema,
  LlmToolInputJsonSchema,
  extractJson,
  type LlmProcessResponse,
} from '@/core/llm/schema';
import { parseLmsDateTime, formatIsoLocal, endOfDay } from '@/core/dates';
import { buildRetryPrompt, buildUserPrompt, type PromptAnnouncement } from '@/llm/prompt';
import { callLlm } from '@/llm/providers';
import { itemIdFor, normalizeTitle, SettingsSchema, type Announcement, type LlmConfig } from '@/core/schemas';
import { mergeParsedItems } from '@/core/sync/rules';
import type { ParsedItem } from '@/core/parsers/models';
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

async function processBatch(config: LlmConfig, batch: Announcement[]): Promise<{ ok: boolean; error?: string }> {
  const promptAnnouncements: PromptAnnouncement[] = batch.map((a) => ({
    id: a.id,
    courseCode: a.courseCode,
    title: a.title,
    postedDate: a.postedDate,
    body: a.body.slice(0, LLM_BODY_LIMIT),
  }));
  const tool = { name: LLM_TOOL_NAME, description: LLM_TOOL_DESCRIPTION, inputSchema: LlmToolInputJsonSchema };
  // Prefer the tool call's arguments; fall back to JSON in the text.
  const payloadOf = (reply: { text: string; toolInput: unknown }) =>
    reply.toolInput !== null && reply.toolInput !== undefined ? reply.toolInput : extractJson(reply.text);
  let reply = await callLlm(config, buildUserPrompt(promptAnnouncements), tool);
  let parsed = LlmBatchResultSchema.safeParse(payloadOf(reply));
  if (!parsed.success) {
    reply = await callLlm(config, buildRetryPrompt(promptAnnouncements, parsed.error.message.slice(0, 500)), tool);
    parsed = LlmBatchResultSchema.safeParse(payloadOf(reply));
    if (!parsed.success) return { ok: false, error: 'The AI reply was not valid JSON, even after one retry.' };
  }
  const byId = new Map(parsed.data.results.map((result) => [result.id, result]));
  if (batch.some((a) => !byId.has(a.id))) {
    return { ok: false, error: 'The AI reply did not cover every announcement in the batch.' };
  }

  const now = new Date();
  await db.transaction('rw', db.announcements, db.items, async () => {
    for (const announcement of batch) {
      const result = byId.get(announcement.id)!;
      await db.announcements.update(announcement.id, {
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
      const report = mergeParsedItems(existing, incoming, now);
      await db.items.bulkPut(
        report.items.map((item) => {
          const link = linkFor.get(item.id);
          return link ? { ...item, link } : item;
        }),
      );
    }
  });
  return { ok: true };
}

/** Process every new (or previously failed) announcement, five per call. */
export async function processNewAnnouncements(): Promise<LlmProcessResponse> {
  const stored = await browser.storage.local.get('settings');
  const settings = SettingsSchema.safeParse(stored['settings']);
  if (!settings.success) return { ok: false, processed: 0, failed: 0, error: 'Settings could not be read.' };
  const config = settings.data.llm;
  if (!config.provider || !config.baseUrl || !config.model || !config.apiKey) {
    return { ok: false, processed: 0, failed: 0, error: 'Add your AI provider, base URL, model and API key in Settings first.' };
  }
  const pending = await db.announcements
    .where('state')
    .anyOf('new', 'failed')
    .toArray();
  if (pending.length === 0) return { ok: true, processed: 0, failed: 0 };

  let processed = 0;
  let failed = 0;
  let lastError: string | undefined;
  for (let index = 0; index < pending.length; index += LLM_BATCH_SIZE) {
    const batch = pending.slice(index, index + LLM_BATCH_SIZE);
    try {
      const result = await processBatch(config, batch);
      if (result.ok) {
        processed += batch.length;
        continue;
      }
      lastError = result.error;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    // Nothing partial is saved for a failed batch; stop instead of spending more calls.
    failed = pending.length - processed;
    await db.announcements.bulkUpdate(
      batch.map((a) => ({ key: a.id, changes: { state: 'failed' as const } })),
    );
    break;
  }
  return { ok: failed === 0, processed, failed, error: lastError };
}
