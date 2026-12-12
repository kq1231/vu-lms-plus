# VU LMS Plus

An unofficial browser extension for Virtual University students: a dark-first
redesign of the LMS, all your assignments/quizzes/GDBs/lectures in one place,
and AI processing of announcements only when you ask. **Not affiliated with
Virtual University.**

Status: working and installable. Replaces the older VU Tracker project.

## What it does

- **Dashboard** — what is urgent, one box each for quizzes, assignments and
  GDBs, the important announcements, and what is coming up.
- **Deadlines** — everything not archived, split into what is active now and
  what has not started yet, grouped by when it ends.
- **Archive** — submitted and closed items.
- **Inbox** — announcements from all your courses. Their text is sent to the
  AI provider you choose in Settings only when you click, never on its own.
- **Filters** — filter chips by course, kind and status on every page; each
  page keeps its own selection.
- **Sync** — your courses and activities are fetched from the LMS when you
  sync.

## Install

1. Run a production build (see Development).
2. Open `chrome://extensions`, turn on **Developer mode**, click
   **Load unpacked** and select `.output/chrome-mv3`.
3. Open the LMS in the same browser where you are signed in and sync.

For Firefox, build with `npm run build:firefox` and load the manifest from
`.output/firefox-mv2` on `about:debugging` as a temporary add-on.

## Development

```bash
npm install
npm run dev          # Chrome dev with auto-reload
npm run build        # production build → .output/chrome-mv3
npm run build:firefox
npm run test         # Vitest
```

Local-only storage. The extension never sees or stores your LMS password.
