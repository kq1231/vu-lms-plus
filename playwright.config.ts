import { defineConfig } from '@playwright/test';

/**
 * E2E tests load the built extensions with --load-extension:
 *  - e2e/extension.smoke.test.ts uses the prod build (.output/chrome-mv3),
 *  - e2e/skin.test.ts uses the dev-mode build (.output/chrome-mv3-dev,
 *    whose content-script matches include http://localhost/*) against
 *    fixtures served by scripts/serve-fixtures.mjs,
 *  - e2e/sync.test.ts uses the dev-mode build against scripts/mock-lms.mjs,
 *    which behaves like the live site (postback redirects + the announcement
 *    page method) for the M3 sync engine.
 * `npm run test:ui` builds prod + dev first, then runs everything here.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: 0,
  // Fixtures under real LMS URL paths (the skin detects pages by pathname)
  // plus the mock LMS the sync tests run against.
  webServer: [
    {
      command: 'node scripts/serve-fixtures.mjs',
      url: 'http://localhost:4173/Home.aspx',
      reuseExistingServer: true,
      timeout: 15_000,
    },
    {
      command: 'node scripts/mock-lms.mjs',
      url: 'http://localhost:4545/Home.aspx',
      reuseExistingServer: true,
      timeout: 15_000,
    },
  ],
  // Extensions require headed Chromium (launchPersistentContext).
  use: {
    viewport: { width: 1280, height: 720 },
  },
});
