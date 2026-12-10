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
- 2026-12-10 — Skin CSS is plain hand-written CSS (no Tailwind) scoped under `html.vlp-skin.<page>` classes set by the content script, injected via the manifest's `content_scripts.css` (WXT extracts the imported file) — Tailwind preflight would nuke the LMS page, and class scoping makes "Classic view" a pure class removal; `!important` wins the cascade because the page's own stylesheet loads after manifest CSS.
- 2026-12-10 — `classicView` (skin kill switch) is a separate storage key with its own zod boolean schema in `src/settings/skin.ts`, not a field on the main Settings record — src/core was mid-refactor by the concurrent parser work and the content script only needs two values; migrate into Settings in M4's Settings view if it grows.
- 2026-12-10 — Added the `storage` permission — it was missing entirely, so `browser.storage` was silently unavailable (the M1 settings store masked it by falling back to defaults); minimal, and plan §8 M7 lists storage anyway.
- 2026-12-10 — Skin uses the system font stack, not the bundled Inter — exposing the extension's font files as web_accessible_resources just to style LMS pages widens the manifest surface for little gain.
- 2026-12-10 — Theme-only policy: course home (detected) gets colours only, no layout; quiz-taking, video player and submission pages are NOT in the detector at all in M5, so they can never be skinned (explicitly listed in the skin.css header per plan §5).
- 2026-12-10 — Login restyle keeps VU's own logo (their page, their identity) inside a white chip and hides the promo art/footers — the extension must not use or imitate VU branding for itself, but should not strip it from VU's login page either; a small "VU LMS Plus — unofficial" marker is added via CSS.
- 2026-12-10 — `scripts/serve-fixtures.mjs` maps real LMS URL paths (e.g. `/Home.aspx`) to sanitized fixtures so the skin's pathname detection works in Playwright exactly like on the live site — fixture filenames under fake paths would have forced dev-only detection hacks.
- 2026-12-10 — `vitest.config.ts` pins unit tests to `src/**` — vitest's default glob was picking up `e2e/*.test.ts` (Playwright files) and failing.
- 2026-12-10 — e2e skin tests load the dev-mode build (`.output/chrome-mv3-dev`), and `test:ui` now builds prod + dev first — content-script localhost matches exist only in development mode; also note `http://127.0.0.1` does NOT match a `http://localhost/*` pattern, so fixtures are served under the `localhost` hostname.
- 2026-12-10 — Home overlay ships unverified against the live LMS (needs dashboard.html as a web accessible resource for vulms.vu.edu.pk); verified only against local fixtures, and its failure mode is a harmless error card plus the still-loaded classic page underneath.
- 2026-12-10 — Abu's requirement: the whole extension UI must be pure shadcn/ui, added through the shadcn MCP, because look and feel matters to him. The hand-written components and custom sidebar from M1 do not satisfy it.
- 2026-12-10 — New milestone M5.5 "Pure shadcn UI": replaces the M1 imitations with real shadcn components. It is the NEXT milestone and runs after M2 and M5 are verified and pushed, and before M3. The shadcn requirement overrides the 200-line rule for generated registry code (do not split or trim shadcn files). The LMS skin (src/lms) is CSS over VU's own pages and is out of scope except for matching colour tokens.
- 2026-12-10 — shadcn/ui skill (skills.sh `shadcn/ui`) installed into .agents/skills — gives agents shadcn's own composition rules, CLI reference and theming docs for milestone M5.5 (pure shadcn UI). ZCode does not auto-load it, so the M5.5 brief points the agent at .agents/skills/shadcn/SKILL.md directly.
