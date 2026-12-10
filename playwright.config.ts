import { defineConfig } from '@playwright/test';

/**
 * E2E smoke tests load the built extension (chrome-mv3) with --load-extension.
 * Run `npm run build` first; `npm run test:ui` does both via its precondition
 * note in e2e/README... (kept simple: tests assume a fresh prod build).
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  retries: 0,
  // Extensions require headed Chromium (launchPersistentContext).
  use: {
    viewport: { width: 1280, height: 720 },
  },
});
