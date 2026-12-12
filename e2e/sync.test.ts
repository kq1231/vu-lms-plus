/**
 * Sync + dashboard e2e tests. Run against the DEV-mode extension build
 * (.output/chrome-mv3-dev — content-script matches include http://localhost/*)
 * and the mock LMS (scripts/mock-lms.mjs on :4545), which behaves like the
 * live site: direct GETs of listing pages redirect to Home, POST /Home.aspx
 * with a control's .x/.y (or __EVENTTARGET) redirects to the matching page,
 * and the announcement page method answers {d: html}.
 *
 * CS201P is the deliberately BROKEN course (served the GradeBook fixture) so
 * tests can assert per-course failure isolation.
 *
 * The test never navigates to the real vulms.vu.edu.pk.
 */
import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

import { ALLOWLIST_PATTERNS } from '../src/core/sync/allowlist';
import { DEFAULT_SETTINGS } from '../src/core/schemas';
import {
  clickFab,
  clickMenuItem,
  launchWithExtension,
  readBadge,
  readStorage,
  writeSettings,
  type ExtensionSession,
} from './helpers';

const extensionPath = fileURLToPath(new URL('../.output/chrome-mv3-dev', import.meta.url));
const MOCK = 'http://localhost:4545';
const BROKEN_COURSE = 'CS201P';

let session: ExtensionSession;

interface LoggedRequest {
  method: string;
  path: string;
  control: string | null;
}

async function mockControl(path: string): Promise<unknown> {
  const response = await fetch(`${MOCK}${path}`, { method: path === '/__mock/requests' ? 'GET' : 'POST' });
  return response.json();
}

async function readSyncState(): Promise<Record<string, unknown> | undefined> {
  return (await readStorage(session, 'syncState')) as Record<string, unknown> | undefined;
}

/** Poll until the persisted sync status matches `statuses`. */
async function waitForStatus(statuses: string[], timeoutMs = 60_000): Promise<Record<string, unknown>> {
  let state: Record<string, unknown> | undefined;
  await expect
    .poll(async () => {
      state = await readSyncState();
      return state?.['status'];
    }, { timeout: timeoutMs, intervals: [500, 1_000] })
    .toMatch(new RegExp(`^(${statuses.join('|')})$`));
  return state!;
}

async function openDashboard(hash = '#/today'): Promise<Page> {
  const page = await session.context.newPage();
  await page.goto(`${session.extensionOrigin}/dashboard.html${hash}`);
  return page;
}

/** Row counts straight from the extension's IndexedDB (via a dashboard page). */
async function readCounts(): Promise<{ items: number; announcements: number; courses: number }> {
  const page = await openDashboard('#/today');
  const counts = await page.evaluate(
    () =>
      new Promise<{ items: number; announcements: number; courses: number }>((resolve, reject) => {
        const request = indexedDB.open('vu-lms-plus');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const names = ['items', 'announcements', 'courses'];
          const tx = db.transaction(names, 'readonly');
          const out = { items: 0, announcements: 0, courses: 0 };
          let pending = names.length;
          for (const name of names) {
            const count = tx.objectStore(name).count();
            count.onsuccess = () => {
              out[name as keyof typeof out] = count.result;
              pending -= 1;
              if (pending === 0) resolve(out);
            };
          }
        };
      }),
  );
  await page.close();
  return counts;
}

test.beforeAll(async () => {
  await mockControl('/__mock/reset');
  session = await launchWithExtension(extensionPath);
  // Manual-sync tests: auto-sync off, fast (test-only) request pacing.
  await writeSettings(session, {
    syncPrefs: { intervalMinutes: 180, syncOnOpen: false, requestDelayMs: 40 },
  });
});

test.afterAll(async () => {
  await session.close();
});

test('floating-panel sync fills every course and isolates the broken one', async () => {
  const page = await session.context.newPage();
  await page.goto(`${MOCK}/Home.aspx`, { waitUntil: 'load' });
  await expect
    .poll(() =>
      page.evaluate(() => document.querySelector('vlp-floating')?.shadowRoot?.querySelector('.vlp-fab') != null),
    )
    .toBe(true);
  await clickFab(page);
  await clickMenuItem(page, 'Sync');

  const state = await waitForStatus(['done', 'error'], 90_000);
  expect(state['status']).toBe('done');

  const courses = state['courses'] as Array<{ courseCode: string; ok: boolean; items: number; error?: string }>;
  expect(courses).toHaveLength(8);
  const cs101 = courses.find((c) => c.courseCode === 'CS101')!;
  expect(cs101.ok).toBe(true);
  expect(cs101.items).toBeGreaterThan(0);
  const broken = courses.find((c) => c.courseCode === BROKEN_COURSE)!;
  expect(broken.ok).toBe(false);
  expect(broken.error).toBeTruthy();
  expect(courses.filter((c) => c.ok)).toHaveLength(7);

  // Every POSTed control was allowlisted.
  const log = (await mockControl('/__mock/requests')) as LoggedRequest[];
  const posted = log.filter((r) => r.method === 'POST' && r.control).map((r) => r.control!);
  expect(posted.length).toBeGreaterThan(0);
  for (const control of posted) {
    expect(
      control === 'LoadAnnouncementDetailsWebMethod' || ALLOWLIST_PATTERNS.some((re) => re.test(control)),
      control,
    ).toBe(true);
  }

  // The dashboard shows the courses.
  const dash = await openDashboard('#/courses');
  await expect(dash.locator('[data-slot="card"]', { hasText: 'CS101' }).first()).toBeVisible();
  await expect(dash.locator('[data-slot="card"]', { hasText: BROKEN_COURSE }).first()).toBeVisible();
  await dash.close();
  await page.close();
});

test('the badge is a number (or empty when nothing is due soon)', async () => {
  const badge = await readBadge(session);
  expect(badge.text).toMatch(/^\d*$/);
});

test('second sync from the dashboard never duplicates items', async () => {
  const before = await readCounts();
  expect(before.courses).toBe(7);
  expect(before.items).toBeGreaterThan(0);
  expect(before.announcements).toBeGreaterThan(0);

  // Clear the last run's state first, so "done" can only mean a fresh run
  // (no LMS tab is open now: the background must open the mock Home itself).
  const dash = await openDashboard('#/today');
  await dash.evaluate(
    () =>
      new Promise<void>((resolve) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const chromeApi = (globalThis as any).chrome;
        chromeApi.storage.local.remove('syncState', () => resolve());
      }),
  );
  expect(await readSyncState()).toBeUndefined();
  // Slow enough to catch the run in the act.
  await writeSettings(session, { syncPrefs: { intervalMinutes: 180, syncOnOpen: false, requestDelayMs: 250 } });
  await dash.getByRole('button', { name: /Sync now/ }).click();

  // The run is visible on the button's page WHILE it runs (it used to look dead:
  // the state never became "running", so every progress update was dropped).
  await expect(dash.getByRole('button', { name: /Syncing/ })).toBeVisible({ timeout: 15_000 });
  await expect(dash.getByText(/Course \d+ of \d+: CS101/)).toBeVisible({ timeout: 30_000 });
  const during = await readSyncState();
  expect(during!['status']).toBe('running');

  const state = await waitForStatus(['done'], 90_000);
  expect(state['status']).toBe('done');
  // The broken course is reported again while the others succeed.
  expect((state['courses'] as Array<{ ok: boolean }>).filter((course) => course.ok)).toHaveLength(7);
  await expect(dash.getByText(/Synced 7 of 8 courses at/)).toBeVisible();

  const after = await readCounts();
  expect(after).toEqual(before);
  await dash.close();
  await writeSettings(session, { syncPrefs: { intervalMinutes: 180, syncOnOpen: false, requestDelayMs: 40 } });
});

test('Dashboard and Deadlines render the synced items', async () => {
  const dash = await openDashboard('#/deadlines');
  // Fixture items are all closed: they list here or the view says nothing is open.
  await expect(dash.getByText(/Nothing open|Overdue|Today|Tomorrow|This week|Later/).first()).toBeVisible();
  // No horizontal overflow at phone width.
  await dash.setViewportSize({ width: 390, height: 800 });
  const overflow = await dash.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
  await dash.close();
});

test('Archive lists the closed fixture items', async () => {
  const dash = await openDashboard('#/archive');
  await expect(dash.locator('[data-slot="card"]').first()).toBeVisible();
  await dash.close();
});

test('Inbox lists announcements with a Process with AI button', async () => {
  const dash = await openDashboard('#/inbox');
  await expect(dash.getByRole('button', { name: /Process with AI/ })).toBeVisible();
  await expect(dash.locator('[data-slot="accordion-item"]').first()).toBeVisible();
  await dash.close();
});

test('a sync started from the dashboard is shown on the LMS floating menu too', async () => {
  await mockControl('/__mock/reset');
  const page = await session.context.newPage();
  await page.goto(`${MOCK}/Home.aspx`, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  await writeSettings(session, { syncPrefs: { intervalMinutes: 180, syncOnOpen: false, requestDelayMs: 250 } });

  const dash = await openDashboard('#/dashboard');
  await dash.getByRole('button', { name: /Sync now/ }).click();
  await waitForStatus(['running'], 15_000);

  // The menu's Sync item reads the same stored state, not events of its own tab.
  const syncLabel = () =>
    page.evaluate(
      () =>
        [...(document.querySelector('vlp-floating')?.shadowRoot?.querySelectorAll('.vlp-item') ?? [])]
          .find((item) => item.textContent?.startsWith('Sync'))
          ?.querySelector('.vlp-state')?.textContent,
    );
  await expect.poll(syncLabel, { timeout: 30_000 }).toMatch(/Syncing|Course \d+ of \d+/);
  await waitForStatus(['done'], 90_000);
  await expect.poll(syncLabel, { timeout: 15_000 }).toMatch(/Synced 7 of 8 courses/);
  await dash.close();
  await page.close();
  await writeSettings(session, { syncPrefs: { intervalMinutes: 180, syncOnOpen: false, requestDelayMs: 40 } });
});

test('the AI activity window explains a failure and offers the log', async () => {
  const dash = await openDashboard('#/inbox');
  // No AI provider is configured in this profile: the run must say so, visibly.
  await dash.getByRole('button', { name: /Process with AI/ }).click();
  const window = dash.getByRole('dialog', { name: /AI activity/ });
  await expect(window).toBeVisible();
  await expect(window.getByText(/Stopped —/)).toBeVisible({ timeout: 15_000 });
  await expect(window.getByText(/Add your AI provider/).first()).toBeVisible();

  // A typed message reaches the run (here it fails the same way: no provider).
  await window.getByRole('textbox', { name: 'Message to the AI' }).fill('Make the summaries shorter');
  await window.getByRole('button', { name: 'Send message' }).click();
  await expect(window.getByText('› Make the summaries shorter')).toBeVisible({ timeout: 15_000 });
  await expect(window.getByRole('button', { name: 'Stop' })).toHaveCount(0);

  // The run outlives the page: come back and the failure is still reported.
  await window.getByRole('button', { name: 'Hide', exact: true }).click();
  await dash.getByRole('link', { name: 'Deadlines' }).first().click();
  await expect(dash).toHaveURL(/#\/deadlines/);
  await dash.goBack();
  await expect(dash.getByText(/Last AI run stopped/)).toBeVisible();

  const downloadPromise = dash.waitForEvent('download', { timeout: 15_000 });
  await dash.getByRole('button', { name: /^Log$/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^vlp-ai-log-/);
  await dash.close();
});

test('a failed course offers a sanitized debug capture', async () => {
  const dash = await openDashboard('#/courses');
  const downloadPromise = dash.waitForEvent('download', { timeout: 15_000 });
  await dash.getByRole('button', { name: /Debug capture/ }).first().click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^vlp-debug-/);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  const html = Buffer.concat(chunks).toString('utf8');
  expect(html).toContain('VU LMS Plus debug capture');
  expect(html).not.toMatch(/\b(?:BC|BI|BS|BA|MC|MI|MB|MT|BP|BT)[A-Z]?\d{9,12}\b/);
  expect(html).not.toMatch(/value="\/wEP[A-Za-z0-9+/=]{20,}"/);
  await dash.close();
});

test('expired session shows a clear log-in state', async () => {
  await mockControl('/__mock/expire');
  const dash = await openDashboard('#/today');
  await dash.getByRole('button', { name: /Sync now/ }).click();
  const state = await waitForStatus(['signin-required', 'done', 'error'], 60_000);
  expect(state['status'], String(state['message'])).toBe('signin-required');
  // NOT clicked: it would open the real LMS.
  await expect(dash.getByText(/session expired/i)).toBeVisible();
  await expect(dash.getByRole('button', { name: /Log in to the LMS/ })).toBeVisible();
  await dash.close();
  await mockControl('/__mock/restore');
});

test('Open in LMS clicks the real button on the Home tab', async () => {
  const page = await session.context.newPage();
  await page.goto(`${MOCK}/Home.aspx`, { waitUntil: 'load' });
  // Give the content script time to register this tab with the background.
  await page.waitForTimeout(1500);

  const dash = await openDashboard('#/courses');
  await dash
    .locator('[data-slot="card"]', { hasText: 'CS101' })
    .first()
    .getByRole('button', { name: 'Quizzes', exact: true })
    .click();
  // The same Home tab navigates to the real quiz list (mock: postback -> redirect).
  await expect(page).toHaveURL(/\/Quiz\/QuizList\.aspx/, { timeout: 20_000 });
  await dash.close();
  await page.close();
});

test('the LMS dark theme follows the setting', async () => {
  const page = await session.context.newPage();
  await page.goto(`${MOCK}/Home.aspx`, { waitUntil: 'load' });
  await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('vlp-dark'))).toBe(true);
  await writeSettings(session, { lmsDark: false });
  await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('vlp-dark'))).toBe(false);
  await writeSettings(session, { lmsDark: true });
  await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('vlp-dark'))).toBe(true);
  // Login page fields are never touched by the theme.
  await page.goto(`${MOCK}/LMS_LP.aspx`, { waitUntil: 'load' });
  expect(await page.locator('#txtStudentID').count()).toBe(1);
  await page.close();
});

test('auto-sync on Home open runs when the throttle allows it', async () => {
  const page = await session.context.newPage();
  await page.goto(`${session.extensionOrigin}/dashboard.html#/today`);
  await page.evaluate(
    ({ defaults }) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const chromeApi = (globalThis as any).chrome;
      return Promise.all([
        chromeApi.storage.local.set({
          settings: {
            ...defaults,
            syncPrefs: { intervalMinutes: 180, syncOnOpen: true, requestDelayMs: 40 },
          },
        }),
        chromeApi.storage.local.remove('syncState'),
      ]);
    },
    { defaults: DEFAULT_SETTINGS },
  );

  await page.goto(`${MOCK}/Home.aspx`, { waitUntil: 'load' });
  const state = await waitForStatus(['running', 'done'], 30_000);
  expect(['running', 'done']).toContain(state['status']);
  await waitForStatus(['done'], 90_000);
  await page.close();
});
