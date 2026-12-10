# PROGRESS

Milestone status tracker. Executor: SLLM (GLM 5.3 Flash in Z Code). Plan owner: Abu.

## Milestones

| M   | Name                        | Status   |
|-----|-----------------------------|----------|
| M0  | Spike and fixtures          | in progress |
| M1  | Foundation                  | not started |
| M2  | Parsers, data, planner      | not started |
| M3  | Sync engine                 | not started |
| M4  | Dashboard                   | not started |
| M5  | Skin and overlay            | not started |
| M6  | Announcements with AI       | not started |
| M7  | Cross-browser release prep  | not started |

## M0

- [x] M0.1 Scaffold minimal WXT project; content script for `https://vulms.vu.edu.pk/*`; dev-only Capture page button.
- [ ] M0.2 Abu captures one of each: Home, Quiz list, Assignment list, GDB list, Course home (normal + accordion), Announcements (before/after expanding) → `fixtures/raw/`.
- [ ] M0.3 Sanitize script: strip name/ID, emails, `__VIEWSTATE`, `__EVENTVALIDATION`, session values → `fixtures/`.
- [ ] M0.4 Test sync approaches A/B/C on live session; also test direct fetch of QuizList.aspx.
- [ ] M0.5 `docs/LMS_FINDINGS.md`: confirmed selectors, page structure, chosen sync approach, deviations from plan §4.

### M0.2 capture checklist (for Abu)

Load the extension unpacked from `.output/chrome-mv3` (after `npm run build` — the button only shows in dev builds, so use `npm run dev` instead), log in to the LMS, and on each page below click **Capture page** (bottom-right button):

1. Home.aspx
2. Quiz list page (any course)
3. Assignment list page
4. GDB list page
5. Course home — a normal (standard) course
6. Course home — a short-video/accordion course
7. Announcements list — before expanding an announcement
8. Announcements list — after expanding (body loaded)

Save the downloaded files into `fixtures/raw/`.

## Latest milestone report

MILESTONE: M0  STATUS: partial (M0.1 done, awaiting Abu)
DONE: M0.1 scaffold
VERIFIED: pending first build
NEXT: Abu performs captures (M0.2)
