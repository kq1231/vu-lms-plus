import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Unit tests only (src/**). The e2e/*.test.ts files are Playwright tests run
 * by `npm run test:ui`; vitest must not pick them up (their test/beforeAll
 * come from @playwright/test, not vitest).
 */
export default defineConfig({
  resolve: {
    // Modules under src/bg, src/llm and src/lms import through the "@" alias.
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['src/**/*.test.ts'],
    setupFiles: ['src/core/dom.test-setup.ts'],
    exclude: ['e2e/**', 'node_modules/**', '.output/**', '.wxt/**'],
  },
});
