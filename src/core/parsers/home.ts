/**
 * Home.aspx course grid parser (captures: fixtures 04/23/25/37).
 * Per row the parser reports the course (code + name from the course-home
 * anchor) and every per-course control the sync engine needs to post back
 * with: quizzes, assignments, GDB, announcements (the real
 * `ibtnnnouncements_11` naming), activity session, course home and the
 * current-lesson link. Buttons may be missing or disabled — both are reported.
 */
import { textOf, type PDocument, type PElement } from '../dom';
import { isLoginPage } from './detect';
import { HomeCourseSchema, type HomeCourse, type HomeParseResult } from './models';

const GRID_PREFIX = 'MainContent_gvCourseList_';
const BUTTON_FIELDS = [
  ['quizzes', 'ibtnQuizzes'],
  ['assignments', 'ibtnAssignments'],
  ['gdb', 'ibtnGDB'],
  ['activitySession', 'imgActivitySession'],
  ['announcements', 'ibtnnnouncements_11'],
] as const;

/** __doPostBack('ctl00$MainContent$gvCourseList$ctl00$ibtnCourseHome','') -> the target. */
export function postbackNameFromHref(href: string | null): string | undefined {
  if (!href) return undefined;
  const m = /__doPostBack\('([^']+)'/g.exec(href);
  return m ? m[1]! : undefined;
}

function control(doc: PDocument, id: string, useHref: boolean): HomeCourse['courseHome'] {
  const el = doc.getElementById(id);
  if (!el) return { disabled: false, missing: true };
  const name = useHref
    ? postbackNameFromHref(el.getAttribute('href'))
    : (el.getAttribute('name') ?? postbackNameFromHref(el.getAttribute('href')));
  return {
    postbackName: name && name.length > 0 ? name : undefined,
    disabled: el.hasAttribute('disabled'),
    missing: false,
  };
}

/** Course code + name from the anchor: "CS101 - Introduction to Computing <category> <credits>". */
export function parseCourseHeader(
  doc: PDocument,
  index: number,
  anchor: PElement,
): { code: string; name: string } | null {
  // The anchor's title attribute is the full official name; the visible text
  // can be cut short by the LMS ("Introduction to Programming ...").
  const title = anchor.getAttribute('title')?.trim();
  let text = textOf(anchor);
  // The category and credits live in their own spans; strip them from the tail.
  for (const suffix of [
    textOf(doc.getElementById(`${GRID_PREFIX}lblCourseCredits_${index}`)),
    textOf(doc.getElementById(`${GRID_PREFIX}lblCategory_${index}`)),
  ]) {
    if (suffix && text.endsWith(suffix)) text = text.slice(0, text.length - suffix.length).trim();
  }
  const m = /^([A-Za-z]{2,4}\d{3,4}[PZ]?)\s*-\s*(.+)$/.exec(text);
  if (m) return { code: m[1]!.toUpperCase(), name: title || m[2]!.trim() };
  if (title) {
    return { code: text.split(/\s+/)[0]!.toUpperCase(), name: title };
  }
  return null;
}

function parseRow(doc: PDocument, index: number): HomeCourse | null {
  const anchor = doc.getElementById(`${GRID_PREFIX}ibtnCourseHome_${index}`);
  if (!anchor) return null;
  const header = parseCourseHeader(doc, index, anchor);
  if (!header) return null;

  const creditsMatch = /^(\d+)/.exec(textOf(doc.getElementById(`${GRID_PREFIX}lblCourseCredits_${index}`)));
  const notify = textOf(doc.getElementById(`${GRID_PREFIX}lblNotifyAssignments_${index}`));
  const currentLessonNo = Number(textOf(doc.getElementById(`${GRID_PREFIX}lblCurrentLessonNo_${index}`)));

  const course: Record<string, unknown> = {
    code: header.code,
    name: header.name,
    credits: creditsMatch ? Number(creditsMatch[1]) : undefined,
    instructor: textOf(doc.getElementById(`${GRID_PREFIX}lblinstructor_${index}`)) || undefined,
    currentLessonNo: Number.isFinite(currentLessonNo) && currentLessonNo > 0 ? currentLessonNo : undefined,
    newAssignmentCount: /^\d+$/.test(notify) ? Number(notify) : undefined,
    courseHome: control(doc, `${GRID_PREFIX}ibtnCourseHome_${index}`, true),
    currentLesson: control(doc, `${GRID_PREFIX}lbtnCurrentLesson_${index}`, true),
  };
  for (const [key, base] of BUTTON_FIELDS) {
    course[key] = control(doc, `${GRID_PREFIX}${base}_${index}`, false);
  }
  return HomeCourseSchema.parse(course);
}

/** Parse the Home course grid; login-required / unrecognised / empty never guess. */
export function parseHome(doc: PDocument): HomeParseResult {
  if (isLoginPage(doc)) {
    return { outcome: 'login-required', reason: 'Login page detected (txtStudentID present)' };
  }
  if (!doc.getElementById(`${GRID_PREFIX}ibtnCourseHome_0`)) {
    return { outcome: 'unrecognised', reason: 'No MainContent_gvCourseList course grid found' };
  }
  const courses: HomeCourse[] = [];
  for (let i = 0; i < 30; i++) {
    const row = parseRow(doc, i);
    if (!row) break;
    courses.push(row);
  }
  if (courses.length === 0) {
    return { outcome: 'empty', reason: 'Course grid present but no course rows parsed' };
  }
  return { outcome: 'ok', data: courses };
}
