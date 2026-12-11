/**
 * Strict allowlist for every LMS control the sync engine may post back with
 * (plan §5: sync is strictly read-only — the extension never submits, uploads
 * or answers anything). Every postback name must pass `checkPostbackControl`
 * BEFORE a request is built, and the announcement page-method path is fixed.
 *
 * Two layers of defense:
 * 1. an explicit regex allowlist of the known read-only Home navigation
 *    controls (M0.4-verified names, LMS_FINDINGS §6);
 * 2. a deny pattern over action words (submit/upload/attempt/…) that rejects
 *    a name even if a future allowlist entry accidentally matches one.
 */

export type AllowlistedKind =
  | 'quizzes'
  | 'assignments'
  | 'gdb'
  | 'announcements'
  | 'activitySession'
  | 'courseHome'
  | 'currentLesson';

/** The Home course grid's read-only navigation controls (name attributes). */
const CONTROL_PATTERNS: ReadonlyArray<readonly [AllowlistedKind, RegExp]> = [
  ['quizzes', /^ctl00\$MainContent\$gvCourseList\$ctl\d+\$ibtnQuizzes$/i],
  ['assignments', /^ctl00\$MainContent\$gvCourseList\$ctl\d+\$ibtnAssignments$/i],
  ['gdb', /^ctl00\$MainContent\$gvCourseList\$ctl\d+\$ibtnGDB$/i],
  ['announcements', /^ctl00\$MainContent\$gvCourseList\$ctl\d+\$ibtnnnouncements_11$/i],
  ['activitySession', /^ctl00\$MainContent\$gvCourseList\$ctl\d+\$imgActivitySession$/i],
  ['courseHome', /^ctl00\$MainContent\$gvCourseList\$ctl\d+\$ibtnCourseHome$/i],
  ['currentLesson', /^ctl00\$MainContent\$gvCourseList\$ctl\d+\$lbtnCurrentLesson$/i],
];

/**
 * Action words that must never be posted, whatever the allowlist says
 * (plan M3: "never post anything matching submit/upload/attempt/…").
 */
const DENY_RE =
  /(submit|upload|attempt|reply|save|confirm|delete|remove|update|insert|send|post|login|logout|signin|signout|register|pay|checkout|enroll|drop|grade|reset|cancel|answer|vote)/i;

export type ControlCheck =
  | { allowed: true; kind: AllowlistedKind }
  | { allowed: false; reason: string };

/** Validate one postback control name against the read-only allowlist. */
export function checkPostbackControl(name: string): ControlCheck {
  const trimmed = name.trim();
  if (!trimmed) return { allowed: false, reason: 'empty control name' };
  if (DENY_RE.test(trimmed)) {
    return { allowed: false, reason: `control name matches a forbidden action word: ${trimmed}` };
  }
  for (const [kind, re] of CONTROL_PATTERNS) {
    if (re.test(trimmed)) return { allowed: true, kind };
  }
  return { allowed: false, reason: `control name is not on the read-only allowlist: ${trimmed}` };
}

/** All allowlist regexes (used by tests and by the e2e request-log audit). */
export const ALLOWLIST_PATTERNS: ReadonlyArray<RegExp> = CONTROL_PATTERNS.map(
  ([, re]) => re,
);

/**
 * The only AJAX endpoint the sync may call: the ASP.NET page method that
 * returns an announcement body (verified live, LMS_FINDINGS §3/§6).
 */
export const ANNOUNCEMENT_METHOD_PATH =
  '/Announcements/AnnouncementsList.aspx/LoadAnnouncementDetailsWebMethod';

/** Exact (case-sensitive) match against the single allowed page-method path. */
export function isAnnouncementMethodPath(path: string): boolean {
  return path === ANNOUNCEMENT_METHOD_PATH;
}
