/**
 * Contracts for announcement AI processing (KEEP 5). Pure zod: the model's
 * JSON is never trusted, and the background re-validates what it saves.
 */
import { z } from 'zod';

import { ImportanceSchema, ItemTypeSchema } from '../schemas';

export const LLM_PROCESS = 'vlp/llm-process';
export const LLM_BATCH_SIZE = 5;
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

export const LlmProcessRequestSchema = z.object({
  type: z.literal(LLM_PROCESS),
});
export type LlmProcessRequest = z.infer<typeof LlmProcessRequestSchema>;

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
