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

MILESTONE: M0  STATUS: partial (M0.1 done, awaiting Abu)
DONE: M0.1 scaffold
VERIFIED: pending first build
NEXT: Abu performs captures (M0.2)
