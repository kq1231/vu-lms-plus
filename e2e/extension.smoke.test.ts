import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

import { launchWithExtension } from './helpers';

const extensionPath = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));

test('dashboard loads with the Today empty state and sidebar', async () => {
  const session = await launchWithExtension(extensionPath);
  const page = await session.context.newPage();
  await page.goto(`${session.extensionOrigin}/dashboard.html#/today`);
  await expect(page.getByRole('heading', { name: 'Today', exact: true, level: 2 })).toBeVisible();
  await expect(page.getByText('Nothing open right now')).toBeVisible();
  await expect(page.getByText('VU LMS Plus')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Deadlines' })).toBeVisible();
  await page.close();
  await session.close();
});

test('dashboard navigates to Settings via the sidebar', async () => {
  const session = await launchWithExtension(extensionPath);
  const page = await session.context.newPage();
  await page.goto(`${session.extensionOrigin}/dashboard.html#/today`);
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page).toHaveURL(/#\/settings/);
  await expect(page.getByText('Semester start date')).toBeVisible();
  await page.close();
  await session.close();
});

test('sidebar collapses into the mobile drawer at a narrow viewport', async () => {
  const session = await launchWithExtension(extensionPath);
  const page = await session.context.newPage();
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto(`${session.extensionOrigin}/dashboard.html#/today`);
  // Desktop sidebar is off-canvas on mobile; the trigger opens the Sheet drawer.
  await expect(page.getByRole('button', { name: 'Toggle Sidebar' })).toBeVisible();
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('link', { name: 'Deadlines' })).toBeVisible();
  // Navigating from the drawer closes it and switches the route.
  await drawer.getByRole('link', { name: 'Deadlines' }).click();
  await expect(page).toHaveURL(/#\/deadlines/);
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.close();
  await session.close();
});

test('command palette opens with Ctrl+K and navigates', async () => {
  const session = await launchWithExtension(extensionPath);
  const page = await session.context.newPage();
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`${session.extensionOrigin}/dashboard.html#/today`);
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog');
  await expect(palette).toBeVisible();
  await palette.getByPlaceholder('Type a view name…').fill('dead');
  await palette.getByRole('option', { name: 'Deadlines' }).click();
  await expect(page).toHaveURL(/#\/deadlines/);
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.close();
  await session.close();
});

test('theme toggle in the sidebar footer persists', async () => {
  const session = await launchWithExtension(extensionPath);
  const page = await session.context.newPage();
  await page.goto(`${session.extensionOrigin}/dashboard.html#/today`);
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.getByRole('button', { name: 'Theme' }).click();
  await page.getByRole('menuitemradio', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveClass(/light/);
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  // Reload to prove the setting persisted in chrome.storage.
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/light/);
  // Restore dark for the other tests' default expectations.
  await page.getByRole('button', { name: 'Theme' }).click();
  await page.getByRole('menuitemradio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.close();
  await session.close();
});

test('popup stub renders', async () => {
  const session = await launchWithExtension(extensionPath);
  const page = await session.context.newPage();
  await page.goto(`${session.extensionOrigin}/popup.html`);
  await expect(page.getByText('0 due')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible();
  await page.close();
  await session.close();
});
