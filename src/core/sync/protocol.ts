/**
 * Message and payload contracts for the sync engine (M3). Pure zod schemas:
 * the content script (which talks to the LMS) and the background (which owns
 * Dexie) agree on exactly these shapes, and the background re-validates every
 * payload before it touches the database (plan M3 b).
 *
 * Flow (all messages zod-validated on receipt):
 *   content --vlp/content-ready--> background   (register the live LMS tab)
 *   UI/panel --vlp/sync-request--> background   (ask for a sync)
 *   background --vlp/sync-run--> content        (run the read-only engine)
 *   content --vlp/sync-progress/course/finished--> background (stream results)
 *   UI --vlp/open-lms | vlp/debug-capture-request | vlp/lectures-request--> background
 *   background --vlp/debug-capture-run | vlp/lectures-run--> content
 */
import { z } from 'zod';

import { ParsedItemSchema } from '../parsers/models';
import { CourseRunSummarySchema, PageReportSchema, SyncProgressSchema } from './status';

export const CONTENT_READY = 'vlp/content-ready';
export const SYNC_REQUEST = 'vlp/sync-request';
export const SYNC_RUN = 'vlp/sync-run';
export const SYNC_PROGRESS = 'vlp/sync-progress';
export const SYNC_COURSE = 'vlp/sync-course';
export const SYNC_FINISHED = 'vlp/sync-finished';
export const SYNC_PING = 'vlp/sync-ping';
export const OPEN_LMS = 'vlp/open-lms';
export const OPEN_LMS_PAGE = 'vlp/open-lms-page';

/** A real LMS page of one course that the content script can open from Home. */
export const LmsPageKindSchema = z.enum([
  'home',
  'courseHome',
  'quizzes',
  'assignments',
  'gdb',
  'announcements',
]);
export type LmsPageKind = z.infer<typeof LmsPageKindSchema>;

/**
 * "Open in LMS": the dashboard asks the background to load the LMS Home tab
 * with a command in the URL hash; the content script then clicks the real
 * Home button of that course (read-only navigation, never a submit control).
 */
export const OpenLmsPageMessageSchema = z.object({
  type: z.literal(OPEN_LMS_PAGE),
  courseCode: z.string().min(1),
  kind: LmsPageKindSchema,
});
export type OpenLmsPageMessage = z.infer<typeof OpenLmsPageMessageSchema>;

/** The hash command itself: base64url(JSON {c: courseCode, k: kind}). */
export const OPEN_PAGE_HASH_PREFIX = '#vlp=';
export const OpenPageCommandSchema = z.object({
  c: z.string().min(1),
  k: LmsPageKindSchema,
});
export type OpenPageCommand = z.infer<typeof OpenPageCommandSchema>;

export function encodeOpenPageCommand(command: OpenPageCommand): string {
  const json = JSON.stringify({ c: command.c, k: command.k });
  const base64 = btoa(unescape(encodeURIComponent(json)));
  return OPEN_PAGE_HASH_PREFIX + base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Decode `#vlp=...`; null when the hash is absent or malformed. */
export function decodeOpenPageCommand(hash: string): OpenPageCommand | null {
  if (!hash.startsWith(OPEN_PAGE_HASH_PREFIX)) return null;
  try {
    const base64 = hash
      .slice(OPEN_PAGE_HASH_PREFIX.length)
      .replace(/-/g, '+')
      .replace(/_/g, '/');
    const json = decodeURIComponent(escape(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))));
    const parsed = OpenPageCommandSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
export const DEBUG_CAPTURE_REQUEST = 'vlp/debug-capture-request';
export const DEBUG_CAPTURE_RUN = 'vlp/debug-capture-run';
export const LECTURES_REQUEST = 'vlp/lectures-request';
export const LECTURES_RUN = 'vlp/lectures-run';

/** One parsed announcement with its body text (no HTML ships to the DB). */
export const AnnouncementPayloadSchema = z.object({
  itemId: z.string().min(1),
  title: z.string().min(1),
  /** ISO local date; empty string when the LMS date was unparsable. */
  postedDate: z.string(),
  body: z.string(),
  /** Links found in the body, kept so the Inbox can show them. */
  links: z.array(z.object({ href: z.string().min(1), text: z.string() })).default([]),
});
export type AnnouncementPayload = z.infer<typeof AnnouncementPayloadSchema>;

/** Everything one course produced in a run. Failed courses carry no items. */
export const CourseSyncPayloadSchema = z.object({
  courseCode: z.string().min(1),
  courseName: z.string().min(1),
  ok: z.boolean(),
  error: z.string().optional(),
  pages: z.array(PageReportSchema).default([]),
  items: z.array(ParsedItemSchema).default([]),
  announcements: z.array(AnnouncementPayloadSchema).default([]),
});
export type CourseSyncPayload = z.infer<typeof CourseSyncPayloadSchema>;

/** On-demand course-home (lectures) result. */
export const LecturesPayloadSchema = z.object({
  courseCode: z.string().min(1),
  ok: z.boolean(),
  error: z.string().optional(),
  lessonsTotal: z.number().int().nonnegative().default(0),
  /** Unknown when the LMS does not mark a "(Current)" week. */
  lessonsOpened: z.number().int().nonnegative().nullable().default(null),
  lessonsDone: z.number().int().nonnegative().default(0),
  weeklyGroups: z.number().int().nonnegative().default(0),
  weeksReleased: z.number().int().positive().nullable().default(null),
  layout: z.enum(['accordion', 'index']).default('index'),
});
export type LecturesPayload = z.infer<typeof LecturesPayloadSchema>;

// --- Message schemas ---

export const ContentReadyMessageSchema = z.object({
  type: z.literal(CONTENT_READY),
  pathname: z.string().min(1),
});
export type ContentReadyMessage = z.infer<typeof ContentReadyMessageSchema>;

export const SyncRequestMessageSchema = z.object({ type: z.literal(SYNC_REQUEST) });

/** Liveness probe: "is this tab running a sync?" — the reply is PingReplySchema. */
export const SyncPingCommandSchema = z.object({ type: z.literal(SYNC_PING) });
export type SyncPingCommand = z.infer<typeof SyncPingCommandSchema>;

export const PingReplySchema = z.object({ running: z.boolean() });
export type PingReply = z.infer<typeof PingReplySchema>;

export const SyncRunCommandSchema = z.object({
  type: z.literal(SYNC_RUN),
  runId: z.string().min(1),
  /** Politeness pacing between requests (production default 350). */
  delayMs: z.number().int().min(30).max(5000),
  maxAnnouncementBodies: z.number().int().min(1).max(50),
});
export type SyncRunCommand = z.infer<typeof SyncRunCommandSchema>;

export const SyncProgressMessageSchema = z.object({
  type: z.literal(SYNC_PROGRESS),
  runId: z.string().min(1),
  progress: SyncProgressSchema,
});
export type SyncProgressMessage = z.infer<typeof SyncProgressMessageSchema>;

export const SyncCourseMessageSchema = z.object({
  type: z.literal(SYNC_COURSE),
  runId: z.string().min(1),
  course: CourseSyncPayloadSchema,
});
export type SyncCourseMessage = z.infer<typeof SyncCourseMessageSchema>;

export const SyncFinishedMessageSchema = z.object({
  type: z.literal(SYNC_FINISHED),
  runId: z.string().min(1),
  outcome: z.enum(['done', 'signin-required', 'error']),
  finishedAt: z.string().min(1),
  courses: z.array(CourseRunSummarySchema).default([]),
  message: z.string().optional(),
});
export type SyncFinishedMessage = z.infer<typeof SyncFinishedMessageSchema>;

export const OpenLmsMessageSchema = z.object({ type: z.literal(OPEN_LMS) });
export type OpenLmsMessage = z.infer<typeof OpenLmsMessageSchema>;

export const DebugCaptureRequestSchema = z.object({
  type: z.literal(DEBUG_CAPTURE_REQUEST),
  courseCode: z.string().min(1),
});
export type DebugCaptureRequest = z.infer<typeof DebugCaptureRequestSchema>;

export const DebugCaptureResponseSchema = z.object({
  html: z.string().optional(),
  error: z.string().optional(),
});
export type DebugCaptureResponse = z.infer<typeof DebugCaptureResponseSchema>;

export const DebugCaptureRunSchema = z.object({
  type: z.literal(DEBUG_CAPTURE_RUN),
  courseCode: z.string().min(1),
});
export type DebugCaptureRun = z.infer<typeof DebugCaptureRunSchema>;

export const LecturesRequestSchema = z.object({
  type: z.literal(LECTURES_REQUEST),
  courseCode: z.string().min(1),
});
export type LecturesRequest = z.infer<typeof LecturesRequestSchema>;

export const LecturesRunSchema = z.object({
  type: z.literal(LECTURES_RUN),
  courseCode: z.string().min(1),
});
export type LecturesRun = z.infer<typeof LecturesRunSchema>;

/** Generic reply for fire-and-forget commands. */
export const AckSchema = z.object({
  accepted: z.boolean(),
  reason: z.string().optional(),
});
export type Ack = z.infer<typeof AckSchema>;
