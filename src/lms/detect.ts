/**
 * LMS page detection for the skin (M5).
 *
 * Detection uses location.pathname first and confirms against a couple of DOM
 * markers. If a known path loses its markers (VU redesigned the page), the
 * page downgrades to "other" and no skin CSS applies — the skin must fail
 * safe (plan §5 "Skin rules", §10 risks).
 */

export type PageKind =
  | 'login'
  | 'home'
  | 'quiz-list'
  | 'assignment-list'
  | 'gdb-list'
  | 'announcements'
  | 'course-home'
  | 'other';

interface PageRule {
  kind: Exclude<PageKind, 'other'>;
  /** Lowercased pathname test. */
  paths: string[];
  /** Any of these selectors must exist for the page to be trusted. */
  markers: string[];
}

/**
 * Quiz-taking pages, video player pages and assignment/GDB submission pages
 * are NOT in this list on purpose — they never appear here, so they can never
 * receive skin layout changes. Only these known, read-only page types are
 * skinned; everything else is "other".
 */
const RULES: PageRule[] = [
  {
    kind: 'login',
    paths: ['/', '/lms_lp.aspx'],
    markers: ['#txtStudentID', '#ibtnLogin'],
  },
  {
    kind: 'home',
    paths: ['/home.aspx'],
    markers: ['[id^="MainContent_gvCourseList_"]'],
  },
  {
    kind: 'quiz-list',
    paths: ['/quiz/quizlist.aspx'],
    markers: ['[id^="MainContent_gvTileRepeaterQuiz"]'],
  },
  {
    kind: 'assignment-list',
    paths: ['/assignments/studentassignmentlistview.aspx'],
    markers: ['[id^="MainContent_gvTileRepeaterAssignment"]'],
  },
  {
    kind: 'gdb-list',
    paths: ['/gdb/default.aspx'],
    markers: ['[id^="MainContent_gvTileRepeaterGDB"]'],
  },
  {
    kind: 'announcements',
    paths: ['/announcements/announcementslist.aspx'],
    markers: ['#MainContent_updatePanel', '.accordion-header', '[id^="MainContent_accordionRepeater_Content_"]'],
  },
  {
    kind: 'course-home',
    paths: ['/coursehome.aspx'],
    markers: ['#MainContent_divIndex', '[id^="m_accordion"]'],
  },
];

/** <html> class added per page kind, e.g. `html.vlp-skin.vlp-login`. */
export const PAGE_CLASS: Record<Exclude<PageKind, 'other'>, string> = {
  login: 'vlp-login',
  home: 'vlp-home',
  'quiz-list': 'vlp-quiz-list',
  'assignment-list': 'vlp-assignment-list',
  'gdb-list': 'vlp-gdb-list',
  announcements: 'vlp-announcements',
  'course-home': 'vlp-course-home',
};

export function pageClassOf(kind: PageKind): string | null {
  return kind === 'other' ? null : PAGE_CLASS[kind];
}

interface Queryable {
  querySelector(selectors: string): Element | null;
}

/**
 * Detect the page kind from a pathname, optionally confirming against DOM
 * markers. `doc` may be null before the DOM exists (document_start) — in that
 * case the pathname is trusted and the caller must re-verify once the DOM is
 * ready. A known path without its markers becomes "other".
 */
export function detectPage(pathname: string, doc?: Queryable | null): PageKind {
  // Defensive: strip a query/hash in case a full href is passed instead of
  // location.pathname.
  const path = pathname.toLowerCase().split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
  const rule = RULES.find((r) => r.paths.includes(path));
  if (!rule) return 'other';
  if (doc == null) return rule.kind;
  const found = rule.markers.some((sel) => doc.querySelector(sel) != null);
  return found ? rule.kind : 'other';
}
