/**
 * Page identification helpers shared by all parsers. A parser that does not
 * recognise the page must say so (outcome "unrecognised"), and an expired
 * session shows the login page (outcome "login-required") — never a wrong
 * parse. Pure DOM checks only.
 */
import type { PDocument } from '../dom';

/** The login page: /LMS_LP.aspx carries the student-ID field. */
export function isLoginPage(doc: PDocument): boolean {
  return (
    doc.getElementById('txtStudentID') !== null ||
    doc.getElementById('ibtnLogin') !== null ||
    doc.getElementById('txtPassword') !== null
  );
}

export type PageKind =
  | 'home'
  | 'quizList'
  | 'assignmentList'
  | 'gdbList'
  | 'courseHome'
  | 'announcements'
  | 'login'
  | 'unknown';

/** Marker id prefixes (the tile repeaters have no container id of their own). */
const MARKERS: Array<[PageKind, string]> = [
  ['home', 'MainContent_gvCourseList_'],
  ['quizList', 'MainContent_gvTileRepeaterQuiz_'],
  ['assignmentList', 'MainContent_gvTileRepeaterAssignment_'],
  ['gdbList', 'MainContent_gvTileRepeaterGDB_'],
  ['courseHome', 'MainContent_lstWeeklySchedule_rptIndex_'],
  ['announcements', 'MainContent_accordionRepeater_Content_'],
];

/** Best-effort page classification by marker element. */
export function pageKind(doc: PDocument): PageKind {
  if (isLoginPage(doc)) return 'login';
  for (const [kind, marker] of MARKERS) {
    if (doc.querySelector(`[id^="${marker}"]`) !== null) return kind;
  }
  return 'unknown';
}

/** Extract a course code like CS101 / CS201P / MTH5101 from free text. */
export function extractCourseCode(text: string): string | null {
  const m = /\b([A-Z]{2,4}\d{3,4}[PZ]?)\b/.exec(text.toUpperCase());
  return m ? m[1]! : null;
}
