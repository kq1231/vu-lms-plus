/**
 * On-demand lectures fetch (M3 f): NOT part of a normal sync. Loads one
 * course's home page (the <a> __doPostBack course-home control, so an
 * __EVENTTARGET postback) and runs the M2 courseHome parser. The result
 * carries totals only — the background caches them on the course record
 * with a max age, because one accordion course is ~1.9 MB (DECISIONS.md).
 */
import type { PDocument } from '@/core/dom';
import { parseHome } from '@/core/parsers/home';
import { courseHomeTotals, parseCourseHome } from '@/core/parsers/courseHome';
import { type LecturesPayload } from '@/core/sync/protocol';
import { SignInRequiredError, fetchPage, postbackToPage, HOME_PATH } from './fetcher';

function failed(courseCode: string, error: string): LecturesPayload {
  return {
    courseCode,
    ok: false,
    error,
    lessonsTotal: 0,
    lessonsOpened: null,
    lessonsDone: 0,
    weeklyGroups: 0,
    weeksReleased: null,
    layout: 'index',
  };
}

/** Lessons in weeks up to the LMS's "(Current)" week; null when unknown. */
function openedLessons(
  weeks: Array<{ label: string | null; lessons: unknown[] }>,
  weeksReleased: number | null,
): number | null {
  if (weeksReleased === null) return null;
  let opened = 0;
  for (const week of weeks) {
    const n = Number(/(\d+)/.exec(week.label ?? '')?.[1] ?? 0);
    if (n > 0 && n <= weeksReleased) opened += week.lessons.length;
  }
  return opened;
}

export async function runLectures(courseCode: string): Promise<LecturesPayload> {
  let homeDoc: PDocument;
  try {
    const page = await fetchPage(HOME_PATH);
    homeDoc = page.doc;
  } catch (err) {
    if (err instanceof SignInRequiredError) throw err;
    return failed(courseCode, `Home.aspx could not be fetched: ${String((err as Error).message ?? err)}`);
  }
  const home = parseHome(homeDoc);
  if (home.outcome !== 'ok') {
    return failed(courseCode, home.reason || 'Home.aspx did not match the expected course grid');
  }
  const course = home.data.find((c) => c.code === courseCode.toUpperCase());
  if (!course) {
    return failed(courseCode, `Course ${courseCode} is not on Home`);
  }
  const control = course.courseHome;
  if (control.missing || control.disabled || !control.postbackName) {
    return failed(courseCode, 'The course-home control is not available on Home');
  }
  const page = await postbackToPage(homeDoc, control.postbackName, 'link');
  const parsed = parseCourseHome(page.doc);
  if (parsed.outcome !== 'ok') {
    return failed(courseCode, parsed.reason || 'The course home page did not match the expected structure');
  }
  const totals = courseHomeTotals(parsed.data);
  return {
    courseCode: course.code,
    ok: true,
    lessonsTotal: totals.lessonsTotal,
    lessonsDone: totals.watched,
    lessonsOpened: openedLessons(parsed.data.weeks, totals.weeksReleased),
    weeklyGroups: totals.weeklyGroups,
    weeksReleased: totals.weeksReleased,
    layout: parsed.data.layout,
  };
}
