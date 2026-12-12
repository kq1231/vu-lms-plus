/**
 * Zod schemas for persisted data (plan §6). src/core is pure TS: no browser
 * APIs, no React, no `any`. Parser-output models live in parsers/models.ts.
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
  /** Weekdays (JS getDay: 0=Sun..6=Sat) the student studies this course. */
  studyDays: z.array(z.number().int().min(0).max(6)).default([1, 3, 5]),
  /** Max lectures per day for this course (short-video courses). */
  dailyCap: z.number().int().positive().default(5),
  /** Lectures per week for weekly modes; derived from the mode when absent. */
  weeklyTarget: z.number().int().positive().optional(),
  /** How the mode was set: LMS detection or the student's edit. */
  pacingSource: z.enum(['detected', 'edited']).default('detected'),
  /** Mode detected from the LMS before any student edit. */
  detectedMode: CourseModeSchema.optional(),
  /** Numbers observed when the student last edited pacing, to notice LMS drift. */
  pacingBase: z
    .object({
      lessonsTotal: z.number().int().nonnegative().optional(),
      weeklyGroups: z.number().int().nonnegative().optional(),
      lecturesOpened: z.number().int().nonnegative().optional(),
      recordedAt: z.string(),
    })
    .optional(),
  /**
   * Lecture numbers from the last on-demand course-home fetch (M3 f). Cached
   * with a max age; `fetchedAt` drives the cache. Never set by a normal sync.
   */
  lectureStats: z
    .object({
      lessonsTotal: z.number().int().nonnegative(),
      lessonsOpened: z.number().int().nonnegative().nullable(),
      lessonsDone: z.number().int().nonnegative(),
      weeklyGroups: z.number().int().nonnegative(),
      weeksReleased: z.number().int().positive().nullable(),
      layout: z.enum(['accordion', 'index']),
      fetchedAt: z.string().min(1),
    })
    .optional(),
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

/** One recorded deadline move, oldest first in Item.dateHistory. */
export const DateChangeSchema = z.object({
  /** Previous due date (ISO local). */
  from: z.string(),
  /** New due date (ISO local). */
  to: z.string(),
  /** When the change was observed (ISO local). */
  changedAt: z.string(),
});
export type DateChange = z.infer<typeof DateChangeSchema>;

export const ItemSchema = z.object({
  id: z.string().min(1),
  courseCode: z.string().min(1),
  type: ItemTypeSchema,
  title: z.string().min(1),
  /** Title folded for matching (lowercase, no punctuation, single spaces). */
  normalizedTitle: z.string().min(1),
  startDate: z.string().optional(),
  /** ISO local datetime; no-time LMS dates are stored as end of day. */
  dueDate: z.string(),
  marks: z.number().optional(),
  /** Achieved marks once graded. */
  result: z.number().optional(),
  status: ItemStatusSchema,
  source: ItemSourceSchema,
  link: z.string().optional(),
  /** Past dueDate values this item had, oldest first (deadline drift tracking). */
  dateHistory: z.array(DateChangeSchema),
  firstSeen: z.string(),
  lastSeen: z.string(),
});
export type Item = z.infer<typeof ItemSchema>;

export const AnnouncementStateSchema = z.enum(['new', 'processed', 'failed']);
export type AnnouncementState = z.infer<typeof AnnouncementStateSchema>;

export const ImportanceSchema = z.enum(['high', 'normal', 'low']);
export type Importance = z.infer<typeof ImportanceSchema>;

export const AnnouncementSchema = z.object({
  id: z.string().min(1),
  courseCode: z.string().min(1),
  title: z.string().min(1),
  postedDate: z.string(),
  body: z.string(),
  /** Links found in the body (meeting links, downloads, pages). */
  links: z.array(z.object({ href: z.string().min(1), text: z.string() })).default([]),
  /** Content hash of title+body+links (see core/hash.ts); dedupe key across syncs. */
  hash: z.string().min(1),
  state: AnnouncementStateSchema,
  summary: z.string().optional(),
  importance: ImportanceSchema.optional(),
  processedAt: z.string().optional(),
  /** Why the last AI run could not process it (state "failed"). */
  aiError: z.string().optional(),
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
  /** Minimum minutes between AUTOMATIC syncs (on Home open); 0 disables auto-sync. */
  intervalMinutes: z.number().int().nonnegative(),
  /** Sync automatically when Home.aspx is opened (throttled by intervalMinutes). */
  syncOnOpen: z.boolean(),
  /** Politeness pacing: milliseconds between two LMS requests during a sync. */
  requestDelayMs: z.number().int().min(30).max(5000).default(350),
});
export type SyncPrefs = z.infer<typeof SyncPrefsSchema>;

export const SettingsSchema = z.object({
  /** ISO date the semester started; anchors week numbering. */
  semesterStart: z.string(),
  /** ISO date the semester ends; empty = start + 18 weeks (plan §6). */
  semesterEnd: z.string().default(''),
  theme: ThemeSchema,
  /** Dark theme on the real LMS pages (CSS invert filter). */
  lmsDark: z.boolean().default(true),
  /** Per-course overrides keyed by course code. */
  courseOverrides: z.record(z.string(), CourseSchema.partial()),
  llm: LlmConfigSchema,
  syncPrefs: SyncPrefsSchema,
});
export type Settings = z.infer<typeof SettingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  semesterStart: '',
  semesterEnd: '',
  theme: 'dark',
  lmsDark: true,
  courseOverrides: {},
  llm: { provider: '', baseUrl: '', model: '', apiKey: '' },
  syncPrefs: { intervalMinutes: 180, syncOnOpen: true, requestDelayMs: 350 },
};

/** Parse unknown external data, returning null instead of throwing. */
export function parseSafely<T>(schema: z.ZodType<T>, data: unknown): T | null {
  const result = schema.safeParse(data);
  return result.success ? result.data : null;
}

/**
 * Fold a title for matching (plan §6): lowercase, collapse whitespace,
 * strip punctuation. "Quiz No. 1" and "quiz  no 1" merge into one item.
 */
export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Stable item id: course, type and normalized title identify an item. */
export function itemIdFor(courseCode: string, type: string, normalizedTitle: string): string {
  return `${courseCode}:${type}:${normalizedTitle.replace(/\s+/g, '-')}`;
}
