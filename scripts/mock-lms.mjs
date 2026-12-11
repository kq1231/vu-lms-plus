#!/usr/bin/env node
/**
 * Mock LMS server for the M3 sync e2e tests (dev/test only — never shipped).
 * Behaves like the real site as verified in M0.4 (docs/LMS_FINDINGS.md §6):
 *
 * - A direct GET of a listing page (no postback yet) REDIRECTS to /Home.aspx.
 * - POST /Home.aspx with the hidden inputs + an image button's `.x`/`.y`
 *   (or `__EVENTTARGET` for postback links) 303-redirects to the matching
 *   page. The chosen (kind, course) is remembered server-side, so the
 *   following GET serves that page — exactly the live session behavior.
 * - The announcement page method
 *   POST /Announcements/AnnouncementsList.aspx/LoadAnnouncementDetailsWebMethod
 *   answers `{"d": "<html>"}` per itemId.
 *
 * Course fixtures (from fixtures/sanitized/, never raw/):
 *   quizzes       -> 26 (CS101 content; parsers get the expected course code)
 *   assignments   -> 29, gdb -> 24, announcements -> 27 (itemIds rewritten
 *   per course so courses never collide), course home -> 38 (CS101 accordion)
 *   or 41 (index layout).
 * CS201P (row ctl02) is the deliberately BROKEN course: it is served the
 * GradeBook fixture (real page, wrong structure) so parsers report
 * "unrecognised" and tests can assert per-course failure isolation.
 *
 * Test control endpoints:
 *   POST /__mock/expire    next GET /Home.aspx serves the login page once
 *   POST /__mock/restore   clear the expired flag
 *   GET  /__mock/requests  every request seen so far (JSON, for assertions)
 *   POST /__mock/reset     clear the request log and the route state
 */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'sanitized');
const PORT = Number(process.env.MOCK_LMS_PORT ?? 4545);

/** Home row index (ctlNN) -> course code, matches fixture 04's row order. */
const COURSES = ['CS101', 'CS201', 'CS201P', 'ECO401', 'ENG101', 'MTH202', 'MTH5101', 'VU001'];
const BROKEN_COURSE = 'CS201P';
/** Row ctlNN of the broken course (kept in sync with COURSES). */
const BROKEN_ROW = COURSES.indexOf(BROKEN_COURSE);

const FILES = {
  home: '04-Home.aspx-My-Courses-Fall-2026.html',
  login: '01-initial.html',
  quizzes: '26-initial.html',
  assignments: '29-initial.html',
  gdb: '24-initial.html',
  announcements: '27-initial.html',
  courseHomeAccordion: '38-initial.html',
  courseHomeIndex: '41-initial.html',
  broken: '07-GradeBook-GradeBook.aspx-COUM-DAC.html',
};

const KIND_PATHS = {
  quizzes: '/Quiz/QuizList.aspx',
  assignments: '/Assignments/StudentAssignmentListView.aspx',
  gdb: '/GDB/Default.aspx',
  announcements: '/Announcements/AnnouncementsList.aspx',
  activitySession: '/ActivityCalendar/ActivityCalendar.aspx',
  courseHome: '/CourseHome.aspx',
};

/** Server-side state: the last postback route and the "expired" flag. */
let route = null; // { kind, course }
let expireOnce = false;
/** Every request seen, for the e2e "only allowlisted controls" assertion. */
const requestLog = [];

function fixtureFor(kind, course) {
  if (course === BROKEN_COURSE) return FILES.broken;
  switch (kind) {
    case 'quizzes': return FILES.quizzes;
    case 'assignments': return FILES.assignments;
    case 'gdb': return FILES.gdb;
    case 'announcements': return FILES.announcements;
    case 'courseHome': return course === 'CS101' ? FILES.courseHomeAccordion : FILES.courseHomeIndex;
    default: return FILES.broken;
  }
}

/** Rewrite announcement itemIds per course so courses never collide. */
function announcementsHtmlFor(course, html) {
  return html.replace(/toggleAccordion\('(\d+)'/g, (_m, id) => `toggleAccordion('${course}-${id}'`);
}

async function serveFixture(res, kind, course, extraHeaders = {}) {
  const file = fixtureFor(kind, course);
  let body = await readFile(path.join(ROOT, file), 'utf8');
  if (kind === 'announcements') body = announcementsHtmlFor(course, body);
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function redirect(res, location) {
  res.writeHead(303, { Location: location });
  res.end();
}

function parseBody(raw) {
  return new URLSearchParams(raw ?? '');
}

const server = http.createServer(async (req, res) => {
  const urlPath = decodeURIComponent((req.url ?? '/').split(/[?#]/, 1)[0]);
  const lower = urlPath.toLowerCase();
  let chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const rawBody = Buffer.concat(chunks).toString('utf8');

  try {
    // --- control endpoints (never logged as LMS traffic) ---
    if (lower === '/__mock/expire') {
      expireOnce = true;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
      return;
    }
    if (lower === '/__mock/restore') {
      expireOnce = false;
      route = null;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
      return;
    }
    if (lower === '/__mock/reset') {
      expireOnce = false;
      route = null;
      requestLog.length = 0;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
      return;
    }
    if (lower === '/__mock/requests') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(requestLog));
      return;
    }

    // --- the announcement AJAX page method (no postback needed) ---
    if (
      req.method === 'POST' &&
      lower === '/announcements/announcementslist.aspx/loadannouncementdetailswebmethod'
    ) {
      requestLog.push({ method: 'POST', path: urlPath, control: 'LoadAnnouncementDetailsWebMethod' });
      let itemId = '';
      try {
        itemId = String(JSON.parse(rawBody)?.itemId ?? '');
      } catch {
        itemId = '';
      }
      const body = `<div><p><strong>Announcement: Sample notice</strong></p><p>Body text for announcement ${itemId}. Please read before the deadline.</p></div>`;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ d: body }));
      return;
    }

    // --- Home: GET serves Home (or the login page when "expired"); POST routes a postback ---
    if (lower === '/home.aspx' || lower === '/home.aspx/') {
      if (req.method === 'POST') {
        const params = parseBody(rawBody);
        let control = null;
        let eventTarget = '';
        for (const [key, value] of params) {
          if (key.endsWith('.x')) control = key.slice(0, -2);
          if (key === '__EVENTTARGET' && value) eventTarget = value;
        }
        const name = control || eventTarget;
        requestLog.push({ method: 'POST', path: urlPath, control: name });
        const rowMatch = /\$ctl(\d+)\$([A-Za-z_0-9]+)$/.exec(name ?? '');
        if (rowMatch) {
          const course = COURSES[Number(rowMatch[1])] ?? 'UNKNOWN';
          const controlKind = rowMatch[2];
          const kind =
            controlKind === 'ibtnCourseHome' || controlKind === 'lbtnCurrentLesson'
              ? 'courseHome'
              : controlKind === 'ibtnQuizzes'
                ? 'quizzes'
                : controlKind === 'ibtnAssignments'
                  ? 'assignments'
                  : controlKind === 'ibtnGDB'
                    ? 'gdb'
                    : controlKind === 'ibtnnnouncements_11'
                      ? 'announcements'
                      : controlKind === 'imgActivitySession'
                        ? 'activitySession'
                        : null;
          if (kind && COURSES.includes(course)) {
            route = { kind, course };
            redirect(res, KIND_PATHS[kind]);
            return;
          }
        }
        route = null;
        redirect(res, '/Home.aspx');
        return;
      }
      requestLog.push({ method: 'GET', path: urlPath, control: null, expired: expireOnce });
      // An expired session serves the login page (on the live site this is a
      // redirect to LMS_LP.aspx — UNVERIFIED; the login-page body is what the
      // parsers must detect either way).
      const file = path.join(ROOT, expireOnce ? FILES.login : FILES.home);
      if (expireOnce) {
        expireOnce = false;
        route = null;
      }
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(body);
      return;
    }

    // --- login page ---
    if (lower === '/lms_lp.aspx') {
      requestLog.push({ method: req.method, path: urlPath, control: null });
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(await readFile(path.join(ROOT, FILES.login)));
      return;
    }

    // --- listing pages: a direct GET without a postback redirects to Home ---
    const kindEntry = Object.entries(KIND_PATHS).find(([, p]) => lower === p.toLowerCase());
    if (kindEntry) {
      // [kind, path] — the kind is the key, not the path.
      const [kind] = kindEntry;
      requestLog.push({ method: req.method, path: urlPath, control: null, servedRoute: route });
      if (req.method !== 'GET' || !route || route.kind !== kind) {
        route = null;
        redirect(res, '/Home.aspx');
        return;
      }
      await serveFixture(res, kind, route.course);
      return;
    }

    // --- static passthrough for anything else under known fixture paths ---
    requestLog.push({ method: req.method, path: urlPath, control: null });
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`mock-lms: no handler for ${urlPath}`);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(String(err));
  }
});

server.listen(PORT, () => {
  console.log(`mock LMS on http://localhost:${PORT}/ (fixtures: ${ROOT})`);
});
