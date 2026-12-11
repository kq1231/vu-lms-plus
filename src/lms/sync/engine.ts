/**
 * The sync engine run (M3 a): GET Home -> parse courses -> per course,
 * SEQUENTIALLY (never parallel, polite delay between requests): quizzes,
 * assignments, GDB, announcements list + each body via the page method.
 * Strictly read-only: only allowlisted controls are ever posted. One course
 * failing never touches the others (their results still ship), and a failed
 * page's HTML is kept (in memory, sanitized on export) for the debug capture.
 */
import { parseHome } from '@/core/parsers/home';
import { parseQuizzes } from '@/core/parsers/quizzes';
import { parseAssignments } from '@/core/parsers/assignments';
import { parseGdbs } from '@/core/parsers/gdb';
import { parseAnnouncements } from '@/core/parsers/announcements';
import type { HomeCourse, ParsedItem } from '@/core/parsers/models';
import {
  type AnnouncementPayload,
  type CourseSyncPayload,
} from '@/core/sync/protocol';
import type { CourseRunSummary, PageReport, SyncStep } from '@/core/sync/status';
import type { PDocument } from '@/core/dom';
import { SignInRequiredError, fetchPage, postbackToPage, fetchAnnouncementBody, HOME_PATH } from './fetcher';
import { clearCaptures, recordFailedPage } from './debug-capture';

export interface RunSyncOptions {
  runId: string;
  /** Politeness pacing between any two requests (production ~350 ms). */
  delayMs: number;
  maxAnnouncementBodies: number;
  onProgress: (progress: { current: number; total: number; courseCode?: string; step?: SyncStep }) => void;
  onCourse: (payload: CourseSyncPayload) => void;
}

export interface RunSyncResult {
  outcome: 'done' | 'signin-required' | 'error';
  finishedAt: string;
  courses: CourseRunSummary[];
  message?: string;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Controls the normal sync walks; each is an input[type=image] postback. */
const LIST_STEPS = [
  { kind: 'quizzes', field: 'quizzes' },
  { kind: 'assignments', field: 'assignments' },
  { kind: 'gdb', field: 'gdb' },
  { kind: 'announcements', field: 'announcements' },
] as const satisfies ReadonlyArray<{ kind: SyncStep; field: keyof HomeCourse }>;

function summaryOf(payload: CourseSyncPayload): CourseRunSummary {
  return {
    courseCode: payload.courseCode,
    ok: payload.ok,
    error: payload.error,
    items: payload.items.length,
    announcements: payload.announcements.length,
    pages: payload.pages,
  };
}

/** Sync one course: walk its four list pages and collect parsed rows. */
async function syncCourse(
  homeDoc: PDocument,
  course: HomeCourse,
  index: number,
  total: number,
  options: RunSyncOptions,
): Promise<CourseSyncPayload> {
  const pages: PageReport[] = [];
  const items: ParsedItem[] = [];
  const announcements: AnnouncementPayload[] = [];
  let firstError: string | undefined;

  const fail = (error: string): void => {
    if (!firstError) firstError = error;
  };

  for (const { kind, field } of LIST_STEPS) {
    options.onProgress({ current: index, total, courseCode: course.code, step: kind });
    const control = course[field] as HomeCourse['quizzes'];
    if (control.missing || control.disabled) {
      pages.push({ kind, courseCode: course.code, outcome: 'skipped' });
      continue;
    }
    if (!control.postbackName) {
      pages.push({ kind, courseCode: course.code, outcome: 'skipped', error: 'control has no postback name' });
      continue;
    }
    await sleep(options.delayMs);
    try {
      const page = await postbackToPage(homeDoc, control.postbackName, 'image');
      const report = parseListPage(kind, page.doc, course.code);
      pages.push(report.page);
      items.push(...report.items);
      if (kind === 'announcements' && report.announcementHeaders) {
        await sleep(options.delayMs);
        const bodies = await collectAnnouncementBodies(
          report.announcementHeaders,
          report.announcementLoaded ?? new Map(),
          options,
          course.code,
          pages,
          fail,
        );
        announcements.push(...bodies);
      }
      if (report.page.outcome === 'unrecognised' || report.page.outcome === 'fetch-error') {
        recordFailedPage({
          courseCode: course.code,
          kind,
          url: page.finalUrl,
          html: page.html,
        });
        fail(report.page.error ?? `The ${kind} page could not be parsed`);
      }
    } catch (err) {
      if (err instanceof SignInRequiredError) throw err;
      pages.push({ kind, courseCode: course.code, outcome: 'fetch-error', error: String((err as Error).message ?? err) });
      fail(`The ${kind} page request failed`);
    }
  }

  return {
    courseCode: course.code,
    courseName: course.name,
    ok: firstError === undefined,
    error: firstError,
    pages,
    items,
    announcements,
  };
}

type ListParseLike = {
  page: PageReport;
  items: ParsedItem[];
  announcementHeaders?: Array<{ itemId: string; title: string; postedDate: string }>;
  announcementLoaded?: Map<string, string>;
};

/** Parse one list page with the matching M2 parser; never throws. */
function parseListPage(kind: SyncStep, doc: PDocument, courseCode: string): ListParseLike {
  switch (kind) {
    case 'quizzes': {
      const r = parseQuizzes(doc, courseCode);
      const reason = r.outcome === 'ok' ? '' : r.reason;
      return buildListResult(r.outcome, reason, courseCode, kind, r.outcome === 'ok' ? r.data.items : [], r.outcome === 'ok' ? r.data.skipped.length : 0);
    }
    case 'assignments': {
      const r = parseAssignments(doc, courseCode);
      const reason = r.outcome === 'ok' ? '' : r.reason;
      return buildListResult(r.outcome, reason, courseCode, kind, r.outcome === 'ok' ? r.data.items : [], r.outcome === 'ok' ? r.data.skipped.length : 0);
    }
    case 'gdb': {
      const r = parseGdbs(doc, courseCode);
      const reason = r.outcome === 'ok' ? '' : r.reason;
      return buildListResult(r.outcome, reason, courseCode, kind, r.outcome === 'ok' ? r.data.items : [], r.outcome === 'ok' ? r.data.skipped.length : 0);
    }
    case 'announcements': {
      const r = parseAnnouncements(doc, courseCode);
      const ok = r.outcome === 'ok';
      const headers = ok ? r.data.headers : [];
      return {
        page: {
          kind,
          courseCode,
          outcome: ok ? 'ok' : r.outcome,
          announcementCount: headers.length,
          error: ok || r.outcome === 'empty' ? undefined : r.reason,
        },
        items: [],
        announcementHeaders: headers.map((h) => ({ itemId: h.itemId, title: h.title, postedDate: h.postedDate })),
        announcementLoaded:
          ok ? new Map(r.data.loadedBodies.map((b) => [b.itemId, b.text])) : new Map(),
      };
    }
    default:
      return { page: { kind, courseCode, outcome: 'skipped', error: 'not a list step' }, items: [] };
  }
}

function buildListResult(
  outcome: string,
  reason: string | undefined,
  courseCode: string,
  kind: SyncStep,
  items: ParsedItem[],
  skippedCount: number,
): ListParseLike {
  const recognised = outcome === 'ok' || outcome === 'empty';
  return {
    page: {
      kind,
      courseCode,
      outcome: recognised ? (outcome as PageReport['outcome']) : 'unrecognised',
      itemCount: items.length,
      skippedCount,
      error: recognised ? undefined : reason || `The ${kind} page did not match the expected structure`,
    },
    items,
  };
}

async function collectAnnouncementBodies(
  headers: Array<{ itemId: string; title: string; postedDate: string }>,
  loaded: Map<string, string>,
  options: RunSyncOptions,
  courseCode: string,
  pages: PageReport[],
  fail: (error: string) => void,
): Promise<AnnouncementPayload[]> {
  const bodies: AnnouncementPayload[] = [];
  const capped = headers.slice(0, options.maxAnnouncementBodies);
  for (const header of capped) {
    const cached = loaded.get(header.itemId);
    if (cached !== undefined) {
      bodies.push({ itemId: header.itemId, title: header.title, postedDate: header.postedDate, body: cached, links: [] });
      continue;
    }
    try {
      const body = await fetchAnnouncementBody(header.itemId);
      bodies.push({ itemId: header.itemId, title: header.title, postedDate: header.postedDate, body: body.text, links: body.links });
    } catch (err) {
      if (err instanceof SignInRequiredError) throw err;
      pages.push({
        kind: 'announcement-body',
        courseCode,
        outcome: 'fetch-error',
        error: `Body for ${header.itemId} failed: ${String((err as Error).message ?? err)}`,
      });
      fail(`An announcement body could not be fetched`);
    }
  }
  return bodies;
}

/**
 * Run a whole sync. Sign-in-required aborts the run immediately (partial
 * results already shipped via onCourse are kept by the background).
 */
export async function runSync(options: RunSyncOptions): Promise<RunSyncResult> {
  clearCaptures();
  const courses: CourseRunSummary[] = [];
  const finishedAt = () => new Date().toISOString();

  options.onProgress({ current: 0, total: 0, step: 'home' });
  let homeDoc: PDocument;
  let home: ReturnType<typeof parseHome>;
  try {
    const page = await fetchPage(HOME_PATH);
    homeDoc = page.doc;
    home = parseHome(page.doc);
  } catch (err) {
    if (err instanceof SignInRequiredError) {
      return { outcome: 'signin-required', finishedAt: finishedAt(), courses, message: err.message };
    }
    return { outcome: 'error', finishedAt: finishedAt(), courses, message: `Home.aspx could not be fetched: ${String((err as Error).message ?? err)}` };
  }
  if (home.outcome !== 'ok') {
    return {
      outcome: 'error',
      finishedAt: finishedAt(),
      courses,
      message: home.reason || 'Home.aspx did not match the expected course grid',
    };
  }

  const total = home.data.length;
  for (let i = 0; i < total; i++) {
    const course = home.data[i]!;
    options.onProgress({ current: i, total, courseCode: course.code, step: 'quizzes' });
    try {
      const payload = await syncCourse(homeDoc, course, i, total, options);
      options.onCourse(payload);
      courses.push(summaryOf(payload));
    } catch (err) {
      if (err instanceof SignInRequiredError) {
        return { outcome: 'signin-required', finishedAt: finishedAt(), courses, message: err.message };
      }
      courses.push({
        courseCode: course.code,
        ok: false,
        error: String((err as Error).message ?? err),
        items: 0,
        announcements: 0,
        pages: [],
      });
    }
  }
  return { outcome: 'done', finishedAt: finishedAt(), courses };
}
