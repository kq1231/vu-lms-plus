# Decisions

Format: date — decision — one-line reason.

- 2026-12-10 — npm instead of pnpm — pnpm is not installed on this machine.
- 2026-12-10 — M0 keeps the scaffold lean (no React/Tailwind/shadcn yet) — React + shadcn arrive in M1; M0 is only spike + fixtures.
- 2026-12-10 — Capture button ships in the content script but is gated on `import.meta.env.DEV` — it must never appear in production builds.
- 2026-12-10 — `fixtures/raw/` is gitignored; only sanitized `fixtures/` files are committed — raw pages contain the student's name/ID/session state.
- 2026-12-10 — react + react-dom + react-router-dom — dashboard is a full React app (plan M1); hash routing chosen because chrome-extension:// pages have no server-side routing.
- 2026-12-10 — tailwindcss v4 + @tailwindcss/vite — plan-mandated styling stack; vite plugin needs no config file.
- 2026-12-10 — dexie — plan-mandated IndexedDB wrapper, local only.
- 2026-12-10 — zod — plan-mandated validation for every external input.
- 2026-12-10 — @fontsource-variable/inter — bundled font, no CDN fonts per plan.
- 2026-12-10 — class-variance-authority + clsx + tailwind-merge — shadcn/ui component prerequisites (cn/variance helpers).
- 2026-12-10 — lucide-react — shadcn/ui default icon library.
- 2026-12-10 — @radix-ui/react-{tabs,tooltip,dialog,separator,slot,collapsible} + cmdk + sonner + tw-animate-css — runtime deps of the plan's shadcn/ui component set (Tabs, Tooltip, Dialog, Command, Sonner).
- 2026-12-10 — @playwright/test — plan requires Playwright smoke tests against the built extension.
- 2026-12-10 — Settings store is a tiny typed pub/sub wrapper over browser.storage.local with zod validation, not zustand — zustand would be one record of state; a ~70-line wrapper keeps deps down (plan prefers minimal).
- 2026-12-10 — shadcn components hand-wired in src/components/ui (CLI skipped WXT as an unrecognized framework) — CLI output rolled back silently; sources follow shadcn Tailwind-v4 conventions; Sidebar is a lean custom shell (~40% of full shadcn Sidebar surface, same look) to respect the <200-line rule.
- 2026-12-10 — Dev-mode build output lives in .output/chrome-mv3-dev/ — wxt puts non-production-mode builds in a suffixed dir; verification must grep that path.
- 2026-12-10 — Planning role moves from Claude to the in-session agent (Abu's instruction); milestones run back to back without per-milestone gates — Abu wants to start using the extension as soon as possible.
- 2026-12-10 — M2 parsers target the tile repeaters (`gvTileRepeater*`), the Home course grid and the announcement page method; plan §4.2's text-segment model is dropped — the captures show tile layouts and an AJAX endpoint (LMS_FINDINGS §2–§3, §6).
- 2026-12-10 — Sync uses approach A (headless postback, always from a fresh GET of Home.aspx) — verified live in M0.4 (LMS_FINDINGS §6).
- 2026-12-10 — Course home is fetched on demand and cached (one accordion course is ~1.9 MB); lists are synced on every run — keeps a sync fast and polite.
- 2026-12-10 — `check:fixtures` is fixed to flag hidden-field VALUES only, and `sanitize.mjs` stops entity-encoding `__`-prefixed names — the workaround was fragile; the checker was the actual bug.
- 2026-12-10 — linkedom — DOM parsing for src/core parsers (tests/Node now; M3 can pass a browser document — parsers accept a structural PDocument, the import lives only in src/core/dom.ts).
