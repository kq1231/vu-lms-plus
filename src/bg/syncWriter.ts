/**
 * Storage boundary (M3 b): the ONLY place LMS data touches Dexie. The
 * background re-validates every payload with zod (the content script is
 * untrusted input) and applies the M2 rules via core/sync/rules before any
 * write. A failed course is skipped entirely — never wiped.
 */
import { CourseSyncPayloadSchema, LecturesPayloadSchema } from '@/core/sync/protocol';
import { mergeAnnouncements, mergeParsedItems } from '@/core/sync/rules';
import { CourseSchema, type Course } from '@/core/schemas';
import {
  getCourse,
  listAnnouncementsForCourse,
  listItemsForCourse,
  putCourse,
  upsertAnnouncements,
  upsertItems,
} from '@/data/repos';

/** Small fixed palette; a course's color is derived from its code. */
const PALETTE = [
  '#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444',
  '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#64748b',
] as const;

function colorFor(code: string): string {
  let h = 0;
  for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length]!;
}

function baseCourse(code: string, name: string): Course {
  return CourseSchema.parse({
    code,
    name,
    colorHex: colorFor(code),
    mode: 'weekly3',
    detectedMode: 'weekly3',
    // Detection (weekly1/accordion) and student overrides arrive in M4
    // onboarding; M3 stores the standard default.
    pacingSource: 'detected',
  });
}

/**
 * Apply one course's sync result: upsert the course row, merge items with
 * the M2 upsert rules, and merge announcements by content hash. Reads the
 * existing rows first so nothing outside this course is touched.
 */
export async function applyCourseSync(rawPayload: unknown, now: Date): Promise<number> {
  const payload = CourseSyncPayloadSchema.parse(rawPayload);
  if (!payload.ok) return 0; // failed course: skip, never clear

  const existingCourse = await getCourse(payload.courseCode);
  const course = existingCourse
    ? CourseSchema.parse({ ...existingCourse, name: payload.courseName || existingCourse.name })
    : baseCourse(payload.courseCode, payload.courseName);
  await putCourse(course);

  const existingItems = await listItemsForCourse(payload.courseCode);
  const report = mergeParsedItems(existingItems, payload.items, now);
  const itemsWritten = await upsertItems(report.items);

  const existingAnnouncements = await listAnnouncementsForCourse(payload.courseCode);
  const annReport = mergeAnnouncements(
    existingAnnouncements,
    payload.announcements.map((a) => ({ ...a, courseCode: payload.courseCode })),
  );
  await upsertAnnouncements(annReport.announcements);

  return itemsWritten + annReport.announcements.length;
}

/** Max age of the cached lecture numbers before a re-fetch is allowed. */
export const LECTURES_CACHE_MS = 12 * 60 * 60 * 1000;

export function lecturesCacheFresh(course: Course, now: Date): boolean {
  const fetched = course.lectureStats?.fetchedAt;
  if (!fetched) return false;
  const at = Date.parse(fetched);
  return Number.isFinite(at) && now.getTime() - at < LECTURES_CACHE_MS;
}

/** Store a lectures payload on the course record (cache + planner input). */
export async function applyLectures(rawPayload: unknown, now: Date): Promise<boolean> {
  const payload = LecturesPayloadSchema.parse(rawPayload);
  if (!payload.ok) return false;
  const existingCourse = await getCourse(payload.courseCode);
  const base = existingCourse ?? baseCourse(payload.courseCode, payload.courseCode);
  const course = CourseSchema.parse({
    ...base,
    lecturesTotal: payload.lessonsTotal,
    lecturesOpened: payload.lessonsOpened ?? base.lecturesOpened,
    lecturesDone: payload.lessonsDone,
    lectureStats: {
      lessonsTotal: payload.lessonsTotal,
      lessonsOpened: payload.lessonsOpened,
      lessonsDone: payload.lessonsDone,
      weeklyGroups: payload.weeklyGroups,
      weeksReleased: payload.weeksReleased,
      layout: payload.layout,
      fetchedAt: now.toISOString(),
    },
  });
  await putCourse(course);
  return true;
}
