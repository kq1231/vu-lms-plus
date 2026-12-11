/**
 * Dev tool for UI milestones: loads the built chrome-mv3 extension and shoots
 * the dashboard views into docs/screenshots/ (m55-*.png).
 * Run after `npm run build`:  node scripts/shoot-dashboard.mjs
 */
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const extensionPath = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));
const outDir = fileURLToPath(new URL('../docs/screenshots', import.meta.url));
mkdirSync(outDir, { recursive: true });

const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  headless: false,
  args: [
    `--disable-extensions-except=${extensionPath}`,
    `--load-extension=${extensionPath}`,
  ],
});

// Discover the extension id (no background service worker exists yet, M3).
const manager = await context.newPage();
await manager.goto('chrome://extensions/');
const id = await manager.evaluate(async () => {
  const el = document.querySelector('extensions-manager');
  const items = el?.shadowRoot
    ?.querySelector('extensions-item-list')
    ?.shadowRoot?.querySelectorAll('extensions-item');
  return items?.[0]?.id;
});
await manager.close();
if (!id) throw new Error('extension id not found');
const origin = `chrome-extension://${id}`;

/** Set the persisted theme setting before rendering pages. */
async function setTheme(theme) {
  const page = await context.newPage();
  await page.goto(`${origin}/dashboard.html#/settings`);
  await page.evaluate((theme) => {
    const settings = {
      semesterStart: '',
      semesterEnd: '',
      theme,
      courseOverrides: {},
      llm: { provider: '', baseUrl: '', model: '', apiKey: '' },
      syncPrefs: { intervalMinutes: 0, syncOnOpen: false },
    };
    return chrome.storage.local.set({ settings });
  }, theme);
  await page.close();
}

async function shoot(path, file, { width = 1280, height = 720 } = {}) {
  const page = await context.newPage();
  await page.setViewportSize({ width, height });
  await page.goto(`${origin}/dashboard.html#${path}`);
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(outDir, file) });
  await page.close();
  console.log('saved', file);
}

// Dark (default): all 7 views at laptop width + 2 at phone width.
await setTheme('dark');
await shoot('/today', 'm55-today-dark-1280.png');
await shoot('/deadlines', 'm55-deadlines-dark-1280.png');
await shoot('/lectures', 'm55-lectures-dark-1280.png');
await shoot('/inbox', 'm55-inbox-dark-1280.png');
await shoot('/courses', 'm55-courses-dark-1280.png');
await shoot('/archive', 'm55-archive-dark-1280.png');
await shoot('/settings', 'm55-settings-dark-1280.png');
await shoot('/today', 'm55-today-dark-390.png', { width: 390, height: 780 });
await shoot('/settings', 'm55-settings-dark-390.png', { width: 390, height: 780 });

// Mobile drawer open (390px) and command palette open (1280px).
{
  const page = await context.newPage();
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto(`${origin}/dashboard.html#/today`);
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(outDir, 'm55-drawer-dark-390.png') });
  await page.close();
  console.log('saved m55-drawer-dark-390.png');
}
{
  const page = await context.newPage();
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`${origin}/dashboard.html#/today`);
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(outDir, 'm55-palette-dark-1280.png') });
  await page.close();
  console.log('saved m55-palette-dark-1280.png');
}

// Light: 2 views at laptop width.
await setTheme('light');
await shoot('/today', 'm55-today-light-1280.png');
await shoot('/settings', 'm55-settings-light-1280.png');
await setTheme('dark'); // restore the dark default for anything that follows

await context.close();
