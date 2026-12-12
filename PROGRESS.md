# PROGRESS

Milestone status tracker. Executor: SLLM (GLM 5.3 Flash in Z Code). Plan owner: Abu.

## Milestones

| M   | Name                        | Status   |
|-----|-----------------------------|----------|
| M0  | Spike and fixtures          | done |
| M1  | Foundation                  | done |
| M2  | Parsers, data, planner      | done |
| M3  | Sync engine                 | not started |
| M4  | Dashboard                   | not started |
| M5  | Skin and overlay            | done |
| M5.5| Pure shadcn UI               | done |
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

## M2 — Parsers, data, planner (done 2026-12-10)

- [x] M2.1 Fixtures guard fix: `check:fixtures` flags hidden-field VALUES only (tag-level `<input>` scan + JSON-quoted values); `sanitize.mjs` keeps `__`-prefixed names verbatim; `fixtures/sanitized/` regenerated and re-verified clean of IDs/names/emails.
- [x] M2.2 Parsers in `src/core/parsers/` against the real fixtures (zod-validated, discriminated ok/empty/login-required/unrecognised results, never throw): home (courses + every per-course postback incl. the real `ibtnnnouncements_11`), quizzes, assignments, gdb, courseHome (accordion AND index layouts), announcements (static headers + page-method `{d: html}` → plain text), login/unrecognised detection. DOM access only via `src/core/dom.ts` (linkedom; parsers take a structural `PDocument` so M3 can pass a browser document).
- [x] M2.3 Sync rules (§4.3) in `src/core/sync/rules.ts`: upsert by (course, type, normalizedTitle); dates/marks/result refreshed every sync; DATE CHANGED old→new appended to dateHistory with no duplicates; done→pending blocked with a report; assignments get firstSeen=now; missing course pages never wipe data; announcement upserts by content hash.
- [x] M2.4 Categorize in `src/core/categorize/`: Overdue/Today/Tomorrow/This week/Later buckets (Mon–Sun weeks), urgency (today/overdue red, tomorrow amber, within-24h highlight), the 24h toolbar-badge count, archive rules (submitted+past, closed beyond 3-day grace, open never archived), Do/Attend/Exams/Know.
- [x] M2.5 Planner in `src/core/planner/`: pacing defaults + weekly spread (3/week standard, labs 1/week, short-video 5,5,4-style round-up with daily cap + spillover), catch-up allocation (max 1/subject/day, study days, frozen days passed in), detection proposal with reason, student overrides that survive re-sync (pacingBase + notices on LMS drift, reset-to-detected), semester projection (on track/behind/approximate in plain words, needed-per-week).
- [x] M2.6 Schemas extended (DateChange, normalizedTitle, Course pacing fields, Announcement importance enum, Settings.semesterEnd); dates extended (parseLmsDateTime keeps LMS times, no-time = local end-of-day; local ISO round trip; startOfWeek/weekNumber).

Verification (2026-12-10): `npm test` 104/104 (13 M1 + 91 M2); `npm run compile` clean; `npm run build` OK; `npm run build:firefox` OK; `npm run check:fixtures` passes; prod manifests (chrome + firefox) list only `https://vulms.vu.edu.pk/*`; `fixtures/raw/` untouched and never staged; sanitized fixtures grepped clean for student IDs, reg numbers, names, emails.

Known limits (honest): courseHome cannot tell which lectures are *released* (all 16 weeks are in the DOM); it reports per-week lesson counts, watched flags and the "(Current)" week (`weeksReleased`) — release counts must come from Home's current-lesson number or stay approximate. Home's `lblCurrentLessonNo` semantics are ambiguous from captures (CS101: watched+1; CS201: 26 with 0 watched marks) — parsed and reported as-is. GDB result value span was never rendered in the capture → parsed as absent.

## M5 — Skin and overlay (done 2026-12-10)

- [x] M5.1 Skin foundation: page detection (`src/lms/detect.ts`, pathname + DOM markers, fail-safe downgrade to "other"), scoped CSS (`src/lms/skin.css`, every rule under `html.vlp-skin.<page>`, same zinc/indigo tokens as the dashboard, dark default + light following the theme setting), injected via manifest `content_scripts.css`.
- [x] M5.2 Classic view kill switch: global, persisted (`classicView` storage key, zod-validated in `src/settings/skin.ts`), one click in the floating panel; default skin-on for detected pages, off for everything unknown.
- [x] M5.3 Login restyle: real form untouched (#txtStudentID/#txtPassword/#ibtnLogin + hidden inputs restyled only, e2e-verified attributes); VU logo kept in a white chip, promo art/footers hidden, small "VU LMS Plus — unofficial" marker.
- [x] M5.4 Shared theme: Home course grid, quiz/assignment/GDB lists, announcements (cards/tables/buttons); course home is colours-only; quiz-taking/video/submission pages are not detected at all (listed in skin.css header).
- [x] M5.5 Floating button (shadow-root UI `src/lms/floating.ts`): Open dashboard (new tab), Dashboard view (Home only), Classic view toggle, Sync (typed message stub, TODO M3), dev-only Capture page (dynamically imported, tree-shaken from prod).
- [x] M5.6 Home overlay (`src/lms/overlay.ts`): dashboard in a full-size iframe (dashboard.html declared web_accessible_resources for vulms only), "Classic view" drops back to the still-loaded real page; harmless error card fallback if the iframe fails. UNVERIFIED on the live site.
- [x] M5.7 Tests: `scripts/serve-fixtures.mjs` serves fixtures under real LMS paths; 7 Playwright skin tests (form untouched, per-page classes, toggle removes class + persists, floating button, no skin on unknown page, overlay iframe, screenshots); `vitest.config.ts` added so vitest ignores e2e.

Verification (2026-12-10): `npm test` 49/49; `npm run compile` clean; `npm run build` OK; `npm run build:firefox` OK; `npm run test:ui` 10/10 (3 smoke + 7 skin); `npm run check:fixtures` OK; prod manifest content_scripts matches only `https://vulms.vu.edu.pk/*`, permissions only `storage`, WAR only dashboard.html for vulms; capture code absent from prod bundle. Screenshots in `docs/screenshots/m5-*.png`.

## M5.5 — Pure shadcn UI (done 2026-12-11)

- [x] M5.5.1 Toolchain: root `tsconfig.json` got explicit `baseUrl` + `paths` so the shadcn CLI resolves `@/` inside the repo (the earlier "CLI refuses WXT" was the CLI writing to a stray `CODING/src/` one level up — cleaned up); `npx shadcn@latest add @shadcn/… --overwrite` installed 27 components + `use-mobile` hook, replacing all 11 hand-written files; a no-overwrite dry-run reports "skip (identical)" for all 28 files (verbatim registry proof).
- [x] M5.5.2 Theme: stock shadcn zinc (registry `cssVarsV4` OKLCH values, `.dark` class strategy, tw-animate-css) replaces the M1 indigo accent; Inter stays mapped via `--font-sans`; `<html>` follows the persisted `theme` setting through `ThemeBridge` (next-themes `forcedTheme`, dark default); skin `--vlp-*` tokens aligned.
- [x] M5.5.3 Shell: real shadcn Sidebar (Provider/Header/Content/Footer/Group/Menu/MenuButton/Trigger/Inset/Rail) with the 7 views, Sheet mobile drawer below md, Ctrl/Cmd+B toggle, "VU LMS Plus — unofficial" identity in the header, theme DropdownMenu in the SidebarFooter (persisted); Ctrl/Cmd+K Command palette listing the 7 views.
- [x] M5.5.4 Views: per-view shells (PageHeader + shared ViewEmpty Card+Badge+Button / ViewLoading Skeletons / ViewError Alert patterns); Settings persists semester start/end; popup rebuilt on Card/Badge/Button with a working Dashboard link.
- [x] M5.5.5 Tests + screenshots: smoke tests cover desktop nav, mobile drawer at 390px, Ctrl+K palette and theme persistence; 13 m55-*.png screenshots (7 views dark 1280px, 2 dark 390px, drawer, palette, 2 light 1280px) reviewed — no overlap, no horizontal scroll, correct contrast.

Verification (2026-12-11): `npm test` 104/104; `npm run compile` clean; `npm run build` OK; `npm run build:firefox` OK; `npm run test:ui` 13/13 (6 smoke + 7 skin); `npm run check:fixtures` OK; prod manifests (chrome + firefox) content_scripts matches only `https://vulms.vu.edu.pk/*`, permissions only `storage`, WAR only dashboard.html for vulms; dev build adds `http://localhost/*`; shadcn audit checklist walked; unused `@radix-ui/react-*` packages removed.

## Latest milestone report

MILESTONE: M5.5  STATUS: done
DONE: M5.5.1 real shadcn CLI toolchain (tsconfig paths fix; 27 components + use-mobile hook replace all hand-written files; dry-run "skip (identical)" proof) | M5.5.2 stock zinc theme + ThemeBridge (persisted theme drives html class + Toaster; skin tokens aligned) | M5.5.3 real Sidebar shell (mobile Sheet drawer, Ctrl/Cmd+B, theme menu in footer, unofficial identity) + Ctrl/Cmd+K command palette | M5.5.4 view shells (PageHeader, ViewEmpty/ViewLoading/ViewError), working Settings dates, popup on shadcn primitives | M5.5.5 smoke tests (desktop nav, 390px drawer, palette, theme persistence) + 13 reviewed screenshots
NOT DONE / DEVIATIONS: the CLI's CSS updater was deliberately not applied to dashboard.css (it would inject a legacy Tailwind-v3 HSL sidebar block keyed on the old `--sidebar-background` name; the v4 sidebar tokens were already present from registry data) — documented in DECISIONS.md; empty states compose Card+Badge+Button per the brief instead of the newer `Empty` primitive (not in the brief's component list)
VERIFIED: test 104/104 | compile clean | build ok (chrome) | build:firefox ok | test:ui 13/13 (6 smoke + 7 skin) | check:fixtures ok | prod manifests vulms-only, storage only, WAR dashboard.html vulms-only; dev build adds http://localhost/* | all 28 registry files byte-identical (`npx shadcn@latest add --dry-run` → "skip (identical)") | screenshots in docs/screenshots/m55-*.png
UNVERIFIED ASSUMPTIONS STILL OPEN: live-site behaviour of the Home overlay (M5, unchanged); Sidebar's cookie-based collapse state on chrome-extension origins is not asserted by tests (cosmetic)
DECISIONS I NEED FROM ABU: none
NEXT MILESTONE READY TO START: yes — M3 (sync engine)

Previous (M2): parsers, sync rules, categorize, planner (104 tests).
DONE: M2.1 fixtures guard VALUE-only fix + clean regeneration; M2.2 parsers (home/quizzes/assignments/gdb/courseHome/announcements + login & unrecognised detectors) tested against the sanitized fixtures; M2.3 sync rules (§4.3 upsert, dateHistory, done→pending block, firstSeen, no-wipe); M2.4 categorize (buckets, urgency, 24h badge, archive, Do/Attend/Exams/Know); M2.5 planner (pacing, spread, catch-up with frozen days, detection proposal, overrides with drift notices, semester projection); M2.6 schema/date extensions
VERIFIED: test 104/104 | compile clean | build ok (chrome) | build:firefox ok | check:fixtures ok | prod manifests vulms-only | fixtures/raw untouched & unstaged
UNVERIFIED: live-site parse behaviour beyond the captured pages (quiz attempt page, GDB detail, assignment submit page, Load More announcements, exam pages — none captured); lblCurrentLessonNo semantics
NEXT: M3 — sync engine (parsers + rules are ready to wire into approach A)

Previous (M5): skin foundation, classic-view kill switch, login restyle, shared theme, floating panel, Home overlay, fixture server + 7 Playwright skin tests. VERIFIED: test 49/49, test:ui 10/10, prod manifest vulms-only. UNVERIFIED live: login styling details, overlay iframe on the real origin, sync button (M3 pending).

Previous (M1): M1.1–M1.7 done — dashboard shell, tokens, Dexie, settings store, Playwright smoke (3).

Previous (M1): M1.1–M1.7 done — dashboard shell, tokens, Dexie, settings store, Playwright smoke (3).
DONE: M1.1 React+Tailwind v4+shadcn foundations & tokens; M1.2 core zod schemas + date helpers (13 vitest tests); M1.3 Dexie DB (courses/items/announcements) + typed repos; M1.4 dashboard (sidebar + hash router + 7 empty-state views); M1.5 popup stub; M1.6 zod-validated browser.storage.local settings store; M1.7 Playwright smoke tests (3)
VERIFIED: build / build:firefox / compile (strict) / test (13) / test:ui (3) / check:fixtures all pass; prod manifest vulms-only, dev build (.output/chrome-mv3-dev) adds http://localhost/*; git clean
NEXT: M2 — parsers for captured pages into Course/Item/Announcement; M0 is complete

Previous (M0): M0.1-M0.5 all done. Key finding: announcements page-method fetch POST /Announcements/AnnouncementsList.aspx/LoadAnnouncementDetailsWebMethod {itemId} -> {d: html} may replace postback-click announcement fetching entirely.

## Personal MVP — running log (2026-12-11)

Scope changed to a personal MVP (no publishing). Done and verified on fixtures:
- Sync engine (approach A), auto-sync on Home open every 3 h, "Sync now", sign-in state, badge.
  Fixed two bugs that broke it on every page: linkedom bundled into the content script, and the mock's listing redirect.
- Views: Today (due within 24 h first, red), Deadlines (grouped, filters), Inbox (announcements + links + Process with AI), Archive, Courses, Settings.
- Announcement AI via tool calling (Anthropic-style or OpenAI-style, zod-validated, one retry), optional host permission on save.
- Open in LMS: Home tab gets a #vlp= command; the content script clicks the course's real button.
- Dark theme on all LMS pages: CSS invert filter, switch in Settings and the floating panel. The M5 restyle skin is removed.
- Deferred: lectures/pacing, onboarding, export/import, popup work, store listing.
- Tests: 133 unit + 17 browser (mock LMS; real vulms.vu.edu.pk is blocked in tests).
- 2026-12-12 (after the first live use) —
  - Sync buttons looked dead: the background never wrote the `started` event, so the state never became `running` and every progress update was dropped. Fixed; one `SyncControls` (button + status line + progress) on the Dashboard, Courses and the popup, and the LMS floating menu reads the same stored state. Refused starts and failed debug captures now say why (toasts); a run whose tab went away is detected by pinging the LMS tabs.
  - Empty quiz/assignment/GDB lists (CS201, ENG101, VU001 failed as "unrecognised") parse as `empty` — the LMS renders only the `MainContent_divRecord` frame. Fixtures 46-48 are the debug captures.
  - AI: the run is a persisted record (`aiRun`) — the button keeps its state across pages, one run at a time, the reason is stored on each failed announcement (`aiError`), and the "AI activity" window shows steps, streamed text, the tool call and errors live (providers are called with `stream: true`); "Download log" exports the run. All pending announcements go to the model in ONE call (was 5 per call, sequentially).
    The window has a message box (shapes the next reply, or reworks the last run when idle) and Stop.
    Fixed a bug found on the way: every AI run after the first was refused as "already running".
  - "Today" is now "Dashboard": urgent (due within 24 h or overdue), important announcements (AI `high`, last 14 days), coming up, recently closed. `/today` redirects.
  - Course names on the Courses cards are no longer clamped.
  - Tests: 156 unit + 18 browser. Still not verified live: the streamed AI call against a real provider (covered against a fake SSE stream only).
- Not verified live: sync against the real LMS with this build, Open in LMS on the real site, the AI call with a real key.
