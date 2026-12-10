/**
 * Zod schemas for every piece of external data (plan §6). src/core is pure TS:
 * no browser APIs, no React, no `any`.
 */
import { z } from 'zod';

export const CourseModeSchema = z.enum(['weekly3', 'weekly1', 'accordion', 'manual']);
export type CourseMode = z.infer<typeof CourseModeSchema>;

export const CourseSchema = z.object({
  /** LMS course code, e.g. "CS201". Primary key. */
  code: z.string().min(1),
  name: z.string().min(1),
  /** UI color, "#rrggbb". */
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  mode: CourseModeSchema,
  lecturesTotal: z.number().int().nonnegative().optional(),
  lecturesOpened: z.number().int().nonnegative().optional(),
  lecturesDone: z.number().int().nonnegative().optional(),
});
export type Course = z.infer<typeof CourseSchema>;

export const ItemTypeSchema = z.enum([
  'assignment',
  'quiz',
  'gdb',
  'exam',
  'session',
  'lecture',
  'lab',
  'notice',
]);
export type ItemType = z.infer<typeof ItemTypeSchema>;

export const ItemStatusSchema = z.enum(['todo', 'submitted', 'closed']);
export type ItemStatus = z.infer<typeof ItemStatusSchema>;

export const ItemSourceSchema = z.enum(['lms', 'announcement', 'manual']);
export type ItemSource = z.infer<typeof ItemSourceSchema>;

export const ItemSchema = z.object({
  id: z.string().min(1),
  courseCode: z.string().min(1),
  type: ItemTypeSchema,
  title: z.string().min(1),
  startDate: z.string().optional(),
  /** ISO date string. */
  dueDate: z.string(),
  marks: z.number().optional(),
  /** Achieved marks once graded. */
  result: z.number().optional(),
  status: ItemStatusSchema,
  source: ItemSourceSchema,
  link: z.string().optional(),
  /** Past dueDate values this item had, oldest first (deadline drift tracking). */
  dateHistory: z.array(z.string()),
  firstSeen: z.string(),
  lastSeen: z.string(),
});
export type Item = z.infer<typeof ItemSchema>;

export const AnnouncementStateSchema = z.enum(['new', 'processed', 'failed']);
export type AnnouncementState = z.infer<typeof AnnouncementStateSchema>;

export const AnnouncementSchema = z.object({
  id: z.string().min(1),
  courseCode: z.string().min(1),
  title: z.string().min(1),
  postedDate: z.string(),
  body: z.string(),
  /** SHA-256 of title+body; dedupe key across syncs. */
  hash: z.string().min(1),
  state: AnnouncementStateSchema,
  summary: z.string().optional(),
  importance: z.number().min(0).max(1).optional(),
  processedAt: z.string().optional(),
});
export type Announcement = z.infer<typeof AnnouncementSchema>;

export const ThemeSchema = z.enum(['dark', 'light']);
export type Theme = z.infer<typeof ThemeSchema>;

export const LlmConfigSchema = z.object({
  // Empty strings mean "not configured yet"; URL shape is enforced only
  // once a provider is set (union keeps the shipped defaults valid).
  provider: z.string(),
  baseUrl: z.union([z.literal(''), z.string().url()]),
  model: z.string(),
  apiKey: z.string(),
});
export type LlmConfig = z.infer<typeof LlmConfigSchema>;

export const SyncPrefsSchema = z.object({
  /** Minutes between background syncs; 0 disables. */
  intervalMinutes: z.number().int().nonnegative(),
  syncOnOpen: z.boolean(),
});
export type SyncPrefs = z.infer<typeof SyncPrefsSchema>;

export const SettingsSchema = z.object({
  /** ISO date the semester started; anchors week numbering. */
  semesterStart: z.string(),
  theme: ThemeSchema,
  /** Per-course overrides keyed by course code. */
  courseOverrides: z.record(z.string(), CourseSchema.partial()),
  llm: LlmConfigSchema,
  syncPrefs: SyncPrefsSchema,
});
export type Settings = z.infer<typeof SettingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  semesterStart: '',
  theme: 'dark',
  courseOverrides: {},
  llm: { provider: '', baseUrl: '', model: '', apiKey: '' },
  syncPrefs: { intervalMinutes: 0, syncOnOpen: false },
};

/** Parse unknown external data, returning null instead of throwing. */
export function parseSafely<T>(schema: z.ZodType<T>, data: unknown): T | null {
  const result = schema.safeParse(data);
  return result.success ? result.data : null;
}
