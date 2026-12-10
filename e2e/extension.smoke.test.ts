import { chromium, type BrowserContext } from 'playwright';
import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const extensionPath = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));

let context: BrowserContext;
let extensionOrigin: string;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: false,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
    ],
  });
  // No background service worker exists in M1 (no background entrypoint
  // yet), so discover the extension ID from chrome://extensions instead.
  const manager = await context.newPage();
  await manager.goto('chrome://extensions/');
  const id: string | undefined = await manager.evaluate(async () => {
    const el = document.querySelector('extensions-manager');
    const items = el?.shadowRoot
      ?.querySelector('extensions-item-list')
      ?.shadowRoot?.querySelectorAll('extensions-item');
    return items?.[0]?.id;
  });
  await manager.close();
  if (!id) throw new Error('Extension id not found on chrome://extensions');
  extensionOrigin = `chrome-extension://${id}`;
});

test.afterAll(async () => {
  await context.close();
});

test('dashboard loads with the Today empty state', async () => {
  const page = await context.newPage();
  await page.goto(`${extensionOrigin}/dashboard.html#/today`);
  await expect(page.getByRole('heading', { name: 'Nothing due today' })).toBeVisible();
  await expect(page.getByText('VU LMS Plus')).toBeVisible();
  await expect(page.getByText('Nothing due today')).toBeVisible();
  await page.close();
});

test('dashboard navigates to Settings via the sidebar', async () => {
  const page = await context.newPage();
  await page.goto(`${extensionOrigin}/dashboard.html#/today`);
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page).toHaveURL(/#\/settings/);
  await expect(page.getByText('Semester start date')).toBeVisible();
  await page.close();
});

test('popup stub renders', async () => {
  const page = await context.newPage();
  await page.goto(`${extensionOrigin}/popup.html`);
  await expect(page.getByText('0 due')).toBeVisible();
  await page.close();
});
