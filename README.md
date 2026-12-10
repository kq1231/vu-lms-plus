# vu-lms-plus

An unofficial browser extension for Virtual University students: a dark-first
redesign of the LMS, all your assignments/quizzes/GDBs/lectures in one place,
and AI processing of announcements only when you ask. **Not affiliated with
Virtual University.**

Status: early spike (M0). Not installable yet.

## Development

```bash
npm install
npm run dev          # Chrome dev with auto-reload
npm run build        # production build → .output/chrome-mv3
npm run build:firefox
npm run test         # Vitest (added from M2 on)
```

Local-only storage. The extension never sees or stores your LMS password.
