#!/usr/bin/env node
/**
 * Static server for the Playwright skin tests (M5, dev/test only — never
 * shipped). Serves fixtures/sanitized under the REAL LMS URL paths so the
 * content script's pathname-based page detection behaves exactly like it
 * will on vulms.vu.edu.pk. Fixtures carry no external CSS/JS, so the skin
 * CSS under test is the only styling applied.
 *
 * Usage: node scripts/serve-fixtures.mjs   (PORT env var, default 4173)
 */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'fixtures',
  'sanitized',
);
const PORT = Number(process.env.PORT ?? 4173);
// Listen on every interface (dual stack) so "localhost" resolves no matter
// which family the browser picks — the dev manifest matches localhost only.
const HOST = undefined;

/** Real LMS path (lowercased) -> fixture file. */
const MAP = {
  '/': '01-initial.html', // login (site root)
  '/lms_lp.aspx': '01-initial.html',
  '/home.aspx': '04-Home.aspx-My-Courses-Fall-2026.html',
  '/quiz/quizlist.aspx': '26-initial.html',
  '/assignments/studentassignmentlistview.aspx': '29-initial.html',
  '/gdb/default.aspx': '24-initial.html',
  '/announcements/announcementslist.aspx': '27-initial.html',
  '/coursehome.aspx': '41-initial.html',
  // Known but NOT skinned page (used by the "no skin on unknown pages" test).
  '/gradebook/gradebook.aspx': '07-GradeBook-GradeBook.aspx-COUM-DAC.html',
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent((req.url ?? '/').split(/[?#]/, 1)[0]).toLowerCase();
    const mapped = MAP[urlPath];
    const file =
      mapped ??
      (urlPath.startsWith('/fixtures/') ? path.basename(urlPath) : null);
    if (!file) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`No fixture mapped for ${urlPath}`);
      return;
    }
    const body = await readFile(path.join(ROOT, file));
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] ?? 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(body);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(String(err));
  }
});

server.listen(PORT, () => {
  console.log(`fixtures server on http://localhost:${PORT}/ (root: ${ROOT})`);
});
