/**
 * M3 sync engine e2e tests. Run against the DEV-mode extension build
 * (.output/chrome-mv3-dev — content-script matches include http://localhost/*)
 * and the mock LMS (scripts/mock-lms.mjs on :4545), which behaves like the
 * live site: direct GETs of listing pages redirect to Home, POST /Home.aspx
 * with a control's .x/.y (or __EVENTTARGET) redirects to the matching page,
 * and the announcement page method answers {d: html}.
 *
 * Course layout on the mock: CS101/CS201/CS201P/ECO401/ENG101/MTH202/MTH5101/
 * VU001 (fixture 04 row order). CS201P is the deliberately BROKEN course —
 * the mock serves it the GradeBook fixture (wrong structure) so its pages
 * parse as "unrecognised" while every other course succeeds.
 *
 * HARD RULE honored here: the test NEVER navigates to the real
 * vulms.vu.edu.pk and never clicks the sign-in card's "Open the LMS" button
 * (it only asserts the button exists).
 */
import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

import { ALLOWLIST_PATTERNS, ANNOUNCEMENT_METHOD_PATH } from '../src/core/sync/allowlist';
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

async function mockControl(path: string): Promise<unknown> {
  const response = await fetch(`${MOCK}${path}`, { method: path === '/__mock/requests' ? 'GET' : 'POST' });
  return response.json();
}

interface LoggedRequest {
  method: string;
  path: string;
  control: string | null;
}

/** Read the current sync state via an extension page (chrome.storage). */
async function readSyncState(): Promise<Record<string, unknown> | undefined> {
  const raw = (await readStorage(session, 'syncState')) as Record<string, unknown> | undefined;
  return raw;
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

/** Course-card count badges on the Courses view, keyed by course code. */
async function readCourseCounts(page: Page): Promise<Record<string, { items: number; notices: number }>> {
  await expect(page.getByRole('heading', { name: 'Courses', exact: true, level: 2 })).toBeVisible();
  return page.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-slot="card"]')];
    const out: Record<string, { items: number; notices: number }> = {};
    for (const card of cards) {
      const title = card.querySelector('[data-slot="card-title"]')?.textContent?.trim();
      if (!title || !/^[A-Z]{2,4}\d{3,4}[PZ]?$/.test(title)) continue;
      const badges = [...card.querySelectorAll('[data-slot="badge"]')].map((b) => b.textContent ?? '');
      const items = badges.find((t) => /item/.test(t));
      const notices = badges.find((t) => /notice/.test(t));
      out[title] = {
        items: items ? Number(/(\d+)/.exec(items)?.[1] ?? 0) : 0,
        notices: notices ? Number(/(\d+)/.exec(notices)?.[1] ?? 0) : 0,
      };
    }
    return out;
  });
}

/** Click the Sync button in the dashboard's SyncCard. */
async function clickDashboardSync(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Sync now/ }).click();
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

test('floating-panel sync populates courses, items and per-course results', async () => {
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
  expect(courses.length).toBe(8);
  const codes = courses.map((c) => c.courseCode);
  expect(codes).toContain('CS101');
  const cs101 = courses.find((c) => c.courseCode === 'CS101')!;
  expect(cs101.ok).toBe(true);
  expect(cs101.items).toBeGreaterThan(0);
  // The broken course fails while every other course still succeeds.
  const broken = courses.find((c) => c.courseCode === BROKEN_COURSE)!;
  expect(broken.ok).toBe(false);
  expect(broken.error).toBeTruthy();
  expect(courses.filter((c) => c.ok).length).toBe(7);

  // Badge went from empty to a count.
  const badge = await readBadge(session);
  expect(badge.text).toMatch(/^\d+$/);

  // Courses appear in the dashboard with items and announcements.
  const dash = await openDashboard('#/courses');
  const counts = await readCourseCounts(dash);
  expect(Object.keys(counts)).toContain('CS101');
  expect(counts['CS101']!.items).toBe(cs101.items);
  expect(counts['CS101']!.notices).toBeGreaterThan(0);
  await dash.close();

  // Every POSTed control was allowlisted (allowlist import, same rules).
  const log = (await mockControl('/__mock/requests')) as LoggedRequest[];
  const postControls = log.filter((r) => r.method === 'POST' && r.control).map((r) => r.control!);
  expect(postControls.length).toBeGreaterThan(0);
  for (const control of postControls) {
    const allowed =
      control === 'LoadAnnouncementDetailsWebMethod' ||
      ALLOWLIST_PATTERNS.some((re) => re.test(control));
    expect(allowed, control).toBe(true);
  }
  await page.close();
});

test('second sync (dashboard button) upserts without duplicating items', async () => {
  const dash = await openDashboard('#/courses');
  const before = await readCourseCounts(dash);

  await clickDashboardSync(dash);
  await dash.getByRole('button', { name: /Syncing/ }).waitFor({ state: 'visible', timeout: 10_000 }).catch(() => undefined);
  const state = await waitForStatus(['done', 'error'], 90_000);
  expect(state['status']).toBe('done');

  const after = await readCourseCounts(dash);
  // Same keys, same counts — merge, never duplicate.
  expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
  for (const code of Object.keys(before)) {
    expect(after[code]!.items, `${code} items stable`).toBe(before[code]!.items);
    expect(after[code]!.notices, `${code} notices stable`).toBe(before[code]!.notices);
  }
  await dash.close();
});

test('failed course offers a sanitized debug capture download', async () => {
  const dash = await openDashboard('#/today');
  const downloadPromise = dash.waitForEvent('download', { timeout: 15_000 });
  await dash.getByRole('button', { name: /Debug capture/ }).first().click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^vlp-debug-/);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  const html = Buffer.concat(chunks).toString('utf8');
  // Sanitized: header present, no student IDs, hidden values blanked.
  expect(html).toContain('VU LMS Plus debug capture');
  expect(html).not.toMatch(/\b(?:BC|BI|BS|BA|MC|MI|MB|MT|BP|BT)[A-Z]?\d{9,12}\b/);
  expect(html).not.toMatch(/value="\/wEP[A-Za-z0-9+/=]{20,}"/);
  await dash.close();
});

test('expired session shows the sign-in-required state (login fixture)', async () => {
  await mockControl('/__mock/expire');
  const dash = await openDashboard('#/today');
  await clickDashboardSync(dash);
  const state = await waitForStatus(['signin-required', 'done', 'error'], 60_000);
  expect(state['status']).toBe('signin-required');

  // The clear sign-in state with the button (NOT clicked — it would open the
  // real LMS; hard rule: tests never touch vulms.vu.edu.pk).
  await expect(dash.getByText('Please sign in to the LMS')).toBeVisible();
  await expect(dash.getByRole('button', { name: /Open the LMS/ })).toBeVisible();
  await dash.close();
  await mockControl('/__mock/restore');
});

test('lectures load on demand for one course and are cached', async () => {
  const dash = await openDashboard('#/courses');
  const cs101Card = dash.locator('[data-slot="card"]', { hasText: 'CS101' }).first();
  await cs101Card.getByRole('button', { name: /Load lectures/ }).click();

  // The lectures badge appears once the background stored the numbers.
  await expect(cs101Card.getByText(/\d+\/\d+ opened/)).toBeVisible({ timeout: 60_000 });
  const badgeText = await cs101Card.getByText(/\d+\/\d+ opened/).textContent();
  expect(badgeText).toMatch(/^(\d+|\?)\/\d+ opened/);

  // Second click is served from the 12 h cache.
  await cs101Card.getByRole('button', { name: /Reload lectures/ }).click();
  await expect(dash.getByText(/served from cache/)).toBeVisible({ timeout: 30_000 });
  await dash.close();
});

test('auto-sync on Home open runs when the throttle allows it', async () => {
  // Allow auto-sync and clear the "last sync" marker so it is not throttled.
  const page = await session.context.newPage();
  await page.goto(`${session.extensionOrigin}/dashboard.html#/today`);
  await page.evaluate(() => {
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const chromeApi = (window as any).chrome;
    return Promise.all([
      chromeApi.storage.local.set({
        settings: {
          semesterStart: '',
          semesterEnd: '',
          theme: 'dark',
          courseOverrides: {},
          llm: { provider: '', baseUrl: '', model: '', apiKey: '' },
          syncPrefs: { intervalMinutes: 180, syncOnOpen: true, requestDelayMs: 40 },
        },
      }),
      chromeApi.storage.local.remove('syncState'),
    ]);
    /* eslint-enable @typescript-eslint/no-explicit-any */
  });

  await page.goto(`${MOCK}/Home.aspx`, { waitUntil: 'load' });
  const state = await waitForStatus(['running', 'done'], 30_000);
  expect(['running', 'done']).toContain(state['status']);
  await waitForStatus(['done'], 90_000);
  await page.close();
});
