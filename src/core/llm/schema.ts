/**
 * Contracts for announcement AI processing (KEEP 5). Pure zod: the model's
 * JSON is never trusted, and the background re-validates what it saves.
 */
import { z } from 'zod';

import { ImportanceSchema, ItemTypeSchema } from '../schemas';

export const LLM_PROCESS = 'vlp/llm-process';
/** Each announcement body is cut to this many characters before sending. */
export const LLM_BODY_LIMIT = 3500;

/** One event the model found in an announcement. */
export const LlmEventSchema = z.object({
  kind: ItemTypeSchema,
  title: z.string().min(1),
  /** ISO date or null. The model is told never to guess dates. */
  start_date: z.string().nullable(),
  end_date: z.string().nullable(),
  /** A link found in the announcement (meeting link, etc.) or null. */
  link: z.string().nullable(),
  /** True only for something not already listed on the LMS course pages. */
  track: z.boolean(),
});
export type LlmEvent = z.infer<typeof LlmEventSchema>;

export const LlmAnnouncementResultSchema = z.object({
  id: z.string().min(1),
  summary: z.string().min(1),
  importance: ImportanceSchema,
  events: z.array(LlmEventSchema),
});
export type LlmAnnouncementResult = z.infer<typeof LlmAnnouncementResultSchema>;

/** The shape asked from the model: one object with one result per announcement. */
export const LlmBatchResultSchema = z.object({
  results: z.array(LlmAnnouncementResultSchema),
});
export type LlmBatchResult = z.infer<typeof LlmBatchResultSchema>;

/**
 * The result is requested through tool calling (function calling), which
 * current models follow far more reliably than "reply with JSON". The tool's
 * input is the batch result itself; the JSON path stays as a fallback.
 */
export const LLM_TOOL_NAME = 'report_announcements';
export const LLM_TOOL_DESCRIPTION =
  'Report every announcement of the batch: a short summary, its importance and the events it announces.';
export const LlmToolInputJsonSchema: Record<string, unknown> = z.toJSONSchema(LlmBatchResultSchema, {
  target: 'draft-7',
});

export const LlmProcessRequestSchema = z.object({
  type: z.literal(LLM_PROCESS),
});
export type LlmProcessRequest = z.infer<typeof LlmProcessRequestSchema>;

/** Stop the running AI run (the activity window's Stop button). */
export const LLM_STOP = 'vlp/llm-stop';
/** A message typed in the activity window: queued for the running run's next reply, or starts a run. */
export const LLM_SEND = 'vlp/llm-send';
export const LlmSendMessageSchema = z.object({
  type: z.literal(LLM_SEND),
  text: z.string().min(1).max(4000),
});
export type LlmSendMessage = z.infer<typeof LlmSendMessageSchema>;

export const LlmProcessResponseSchema = z.object({
  ok: z.boolean(),
  processed: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  error: z.string().optional(),
});
export type LlmProcessResponse = z.infer<typeof LlmProcessResponseSchema>;

/**
 * Extract the JSON object from a model reply. Accepts a bare object, a
 * ```json fenced block, or prose around the object. Null when unusable.
 */
export function extractJson(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const candidate = (fenced?.[1] ?? text).trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}
