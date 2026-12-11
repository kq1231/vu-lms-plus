/**
 * Zod models for parser output (plan §6, M2). Every parser returns a
 * discriminated result: ok / empty / login-required / unrecognised — it never
 * throws on bad input and never returns partial garbage. These are transfer
 * models (sync maps them onto Item / Course); not persisted as-is.
 */
import { z } from 'zod';

import { ItemStatusSchema, ItemTypeSchema, normalizeTitle } from '../schemas';

export const ParseOutcomeSchema = z.enum(['ok', 'empty', 'login-required', 'unrecognised']);
export type ParseOutcome = z.infer<typeof ParseOutcomeSchema>;

/** A control that triggers an ASP.NET postback (image button or postback link). */
export const PostbackControlSchema = z.object({
  /** The `name` attribute / __doPostBack target, e.g. "ctl00$...$ibtnQuizzes". */
  postbackName: z.string().min(1).optional(),
  /** Present in the DOM but disabled (the LMS grays out unavailable actions). */
  disabled: z.boolean().default(false),
  /** The control was not found on the page at all. */
  missing: z.boolean().default(false),
});
export type PostbackControl = z.infer<typeof PostbackControlSchema>;

const EnvelopeBase = {
  /** Human note for unrecognised pages; empty otherwise. */
  reason: z.string().default(''),
};

export const HomeCourseSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  credits: z.number().int().positive().optional(),
  instructor: z.string().optional(),
  /** LMS "current lesson" number from the Home tile (semantics: student position; not reliably "released"). */
  currentLessonNo: z.number().int().nonnegative().optional(),
  /** Announced count badge on the assignments tile, when present. */
  newAssignmentCount: z.number().int().nonnegative().optional(),
  courseHome: PostbackControlSchema,
  quizzes: PostbackControlSchema,
  assignments: PostbackControlSchema,
  gdb: PostbackControlSchema,
  announcements: PostbackControlSchema,
  activitySession: PostbackControlSchema,
  /** Postback that opens the student's current lesson, when present. */
  currentLesson: PostbackControlSchema.optional(),
});
export type HomeCourse = z.infer<typeof HomeCourseSchema>;

const PageResult = <T extends z.ZodTypeAny>(data: T) =>
  z.discriminatedUnion('outcome', [
    z.object({ outcome: z.literal('ok'), data }).strict(),
    z.object({ outcome: z.literal('empty'), ...EnvelopeBase }).strict(),
    z.object({ outcome: z.literal('login-required'), ...EnvelopeBase }).strict(),
    z.object({ outcome: z.literal('unrecognised'), ...EnvelopeBase }).strict(),
  ]);

export const HomeParseResultSchema = PageResult(z.array(HomeCourseSchema));
export type HomeParseResult = z.infer<typeof HomeParseResultSchema>;

/** One activity row parsed off an LMS list page, ready to become an Item. */
export const ParsedItemSchema = z.object({
  courseCode: z.string().min(1),
  type: ItemTypeSchema,
  title: z.string().min(1),
  normalizedTitle: z.string().min(1).default(''),
  startDate: z.string().optional(),
  /** ISO local datetime; no-time LMS dates are already end-of-day. */
  dueDate: z.string(),
  marks: z.number().optional(),
  result: z.number().optional(),
  status: ItemStatusSchema,
  /** __doPostBack target that opens this activity, when the page has one. */
  postbackName: z.string().optional(),
});
export type ParsedItem = z.infer<typeof ParsedItemSchema>;

/** A row the parser refused (missing dates etc.) — surfaced, never silent. */
export const SkippedRowSchema = z.object({
  index: z.number().int().nonnegative(),
  title: z.string().default(''),
  reason: z.string().min(1),
});
export type SkippedRow = z.infer<typeof SkippedRowSchema>;

const ListDataSchema = z.object({
  courseCode: z.string().min(1),
  items: z.array(ParsedItemSchema),
  skipped: z.array(SkippedRowSchema).default([]),
});
export const ListParseResultSchema = PageResult(ListDataSchema);
export type ListParseResult = z.infer<typeof ListParseResultSchema>;

// --- Course home ---

export const LessonSchema = z.object({
  srNo: z.number().int().positive(),
  title: z.string().min(1),
  postbackName: z.string().optional(),
  /** Seconds; null when the LMS shows "N/A" (non-video lesson). */
  durationSec: z.number().nonnegative().nullable(),
  /** Watched marker (fa-check) rendered by the LMS. */
  watched: z.boolean(),
  discussion: z.enum(['open', 'closed', 'none']),
  contentKinds: z.array(z.enum(['reading', 'assessment', 'video'])),
  /** "Revise" badge: instructor updated the lesson content. */
  revise: z.boolean(),
});
export type Lesson = z.infer<typeof LessonSchema>;

export const WeekGroupSchema = z.object({
  /** 0-based group order as rendered. */
  index: z.number().int().nonnegative(),
  /** "Week 01".."Week 16" for accordion layouts; null for the index layout. */
  label: z.string().nullable(),
  /** The LMS marks exactly one accordion week "(Current)". */
  current: z.boolean().default(false),
  lessons: z.array(LessonSchema),
  /** Activity rows inside the week (assignment/quiz shortcuts). */
  activities: z.array(
    z.object({
      title: z.string().min(1),
      postbackName: z.string().optional(),
    }),
  ),
});
export type WeekGroup = z.infer<typeof WeekGroupSchema>;

export const CourseHomeDataSchema = z.object({
  /** From the page heading, e.g. "CS101"; empty when the heading is missing. */
  courseCode: z.string().default(''),
  layout: z.enum(['accordion', 'index']),
  weeks: z.array(WeekGroupSchema).min(1),
  /** Lesson rows the parser refused (never silent). */
  skipped: z.array(SkippedRowSchema).default([]),
});
export type CourseHomeData = z.infer<typeof CourseHomeDataSchema>;
export const CourseHomeParseResultSchema = PageResult(CourseHomeDataSchema);
export type CourseHomeParseResult = z.infer<typeof CourseHomeParseResultSchema>;

// --- Announcements ---

export const AnnouncementHeaderSchema = z.object({
  /** LMS announcement id, from toggleAccordion('237286', '0'). */
  itemId: z.string().min(1),
  /** Rendered position on the page. */
  index: z.number().int().nonnegative(),
  title: z.string().min(1),
  /** "Dec 04, 2026" as ISO local date (end of day). */
  postedDate: z.string(),
});
export type AnnouncementHeader = z.infer<typeof AnnouncementHeaderSchema>;

const AnnouncementListDataSchema = z.object({
  courseCode: z.string().default(''),
  headers: z.array(AnnouncementHeaderSchema),
  /** Bodies already loaded in the captured page (itemId -> plain text). */
  loadedBodies: z.array(z.object({ itemId: z.string(), text: z.string() })).default([]),
  /** The page offers a "Load More" postback (older announcements exist). */
  canLoadMore: z.boolean().default(false),
});
export const AnnouncementListParseResultSchema = PageResult(AnnouncementListDataSchema);
export type AnnouncementListParseResult = z.infer<typeof AnnouncementListParseResultSchema>;

/** A link inside an announcement body (meeting link, download, page). */
export const AnnouncementLinkSchema = z.object({
  href: z.string().min(1),
  text: z.string(),
});
export type AnnouncementLink = z.infer<typeof AnnouncementLinkSchema>;

export const AnnouncementBodyParseResultSchema = z.object({
  itemId: z.string(),
  text: z.string(),
  links: z.array(AnnouncementLinkSchema).default([]),
});
export type AnnouncementBodyParseResult = z.infer<typeof AnnouncementBodyParseResultSchema>;
