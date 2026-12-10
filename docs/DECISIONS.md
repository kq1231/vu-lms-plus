# Decisions

Format: date — decision — one-line reason.

- 2026-12-10 — npm instead of pnpm — pnpm is not installed on this machine.
- 2026-12-10 — M0 keeps the scaffold lean (no React/Tailwind/shadcn yet) — React + shadcn arrive in M1; M0 is only spike + fixtures.
- 2026-12-10 — Capture button ships in the content script but is gated on `import.meta.env.DEV` — it must never appear in production builds.
- 2026-12-10 — `fixtures/raw/` is gitignored; only sanitized `fixtures/` files are committed — raw pages contain the student's name/ID/session state.
