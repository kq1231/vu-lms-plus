# PROGRESS

Milestone status tracker. Executor: SLLM (GLM 5.3 Flash in Z Code). Plan owner: Abu.

## Milestones

| M   | Name                        | Status   |
|-----|-----------------------------|----------|
| M0  | Spike and fixtures          | done |
| M1  | Foundation                  | done |
| M2  | Parsers, data, planner      | not started |
| M3  | Sync engine                 | not started |
| M4  | Dashboard                   | not started |
| M5  | Skin and overlay            | not started |
| M6  | Announcements with AI       | not started |
| M7  | Cross-browser release prep  | not started |

## M1 — Foundation (done 2026-12-10)

- [x] M1.1 React + Tailwind v4 (`@tailwindcss/vite`) + shadcn foundations; design tokens (zinc + indigo accent) in `src/styles/dashboard.css`, dark default + `light` class strategy.
- [x] M1.2 `src/core/schemas.ts` (zod: Course, Item, Announcement, Settings) + `src/core/dates.ts` (parseLmsDate / startOfDay / daysBetween / formatLmsDate) with Vitest tests (13 passing).
- [x] M1.3 `src/data/`: Dexie DB (`courses`, `items`, `announcements`) + typed repositories (`listCourses`, `upsertItems`, …). Unpopulated until M2/M3.
- [x] M1.4 Dashboard entrypoint: sidebar shell (fixed ≥768px, horizontal icon bar below), hash router, 7 views (Today, Deadlines, Lectures, Inbox, Courses, Archive, Settings) — all empty states. Theme toggle in the sidebar works (persisted via settings store).
- [x] M1.5 Popup stub ("Today" placeholder card).
- [x] M1.6 Settings store: typed pub/sub wrapper over `browser.storage.local` + zod validation (`src/settings/useSettings.ts`).
- [x] M1.7 Playwright config + 3 smoke tests loading the built chrome-mv3 (dashboard Today, sidebar navigation to Settings, popup); `tsc --noEmit` strict passes.

Verification (2026-12-10): `npm run build` OK; `npm run build:firefox` OK; `npm run compile` OK; `npm test` 13/13; `npm run test:ui:only` 3/3; prod manifest lists only `https://vulms.vu.edu.pk/*`; dev-mode build (`.output/chrome-mv3-dev/`) adds `http://localhost/*`; `npm run check:fixtures` passes.

## M0

- [x] M0.1 Scaffold minimal WXT project; content script for `https://vulms.vu.edu.pk/*`; dev-only Capture page button.
- [x] M0.2 Abu captures one of each: Home, Quiz list, Assignment list, GDB list, Course home (normal + accordion), Announcements (before/after expanding) → `fixtures/raw/`. (Done 2026-12-10: 45 DOM snapshots + 51 API records; quiz attempt, GDB detail, assignment submit, exam pages still missing — see LMS_FINDINGS §4.)
- [x] M0.3 Sanitize script: strip name/ID, emails, `__VIEWSTATE`, `__EVENTVALIDATION`, session values → `fixtures/`. (`scripts/sanitize.mjs` → `fixtures/sanitized/`, `npm run check:fixtures` passes.)
- [x] M0.4 Test sync approaches A/B/C on live session; also test direct fetch of QuizList.aspx. (Done 2026-12-10: approach A chosen. Plain GET and iframe get redirected to Home; postback works for quizzes, assignments, GDB, course home and announcements. See LMS_FINDINGS §6.)
- [x] M0.5 `docs/LMS_FINDINGS.md`: confirmed selectors, page structure, chosen sync approach, deviations from plan §4. (Sync approach decided in M0.4, see LMS_FINDINGS §6.)

### M0.2 capture checklist (for Abu)

`npm run dev` uses a persistent Chrome profile (`.wxt/chrome-dev-profile/`, gitignored) so you stay logged in between runs. The **Capture page** button (bottom-right) is dev-only. On the announcements page: after expanding an announcement, **wait about 3 seconds** for the body to load asynchronously before clicking Capture. Save downloads into `fixtures/raw/`:

1. Home.aspx
2. Quiz list page (any course)
3. Assignment list page
4. GDB list page
5. Course home — a normal (standard) course
6. Course home — a short-video/accordion course
7. Announcements list — before expanding an announcement
8. Announcements list — after expanding (body loaded)

Then create `fixtures/.private-terms.txt` (gitignored) with your name and student ID, one per line — the pre-commit guard uses it.

### Private-data guard (M0.1 fix round)

- `npm run check:fixtures` scans `fixtures/` (skips `raw/` and the terms file) for: email-like strings, VU-style student IDs, long `__VIEWSTATE`-family values, and any term from `fixtures/.private-terms.txt`.
- Wired as a git `pre-commit` hook (`.git/hooks/pre-commit`, local only — run `git config core.hooksPath` untouched; if you clone fresh, re-create it from the copy in `scripts/pre-commit.sh`).

## Latest milestone report

MILESTONE: M1  STATUS: done
DONE: M1.1 React+Tailwind v4+shadcn foundations & tokens; M1.2 core zod schemas + date helpers (13 vitest tests); M1.3 Dexie DB (courses/items/announcements) + typed repos; M1.4 dashboard (sidebar + hash router + 7 empty-state views); M1.5 popup stub; M1.6 zod-validated browser.storage.local settings store; M1.7 Playwright smoke tests (3)
VERIFIED: build / build:firefox / compile (strict) / test (13) / test:ui (3) / check:fixtures all pass; prod manifest vulms-only, dev build (.output/chrome-mv3-dev) adds http://localhost/*; git clean
NEXT: M2 — parsers for captured pages into Course/Item/Announcement; M0 is complete

Previous (M0): M0.1-M0.5 all done. Key finding: announcements page-method fetch POST /Announcements/AnnouncementsList.aspx/LoadAnnouncementDetailsWebMethod {itemId} -> {d: html} may replace postback-click announcement fetching entirely.
