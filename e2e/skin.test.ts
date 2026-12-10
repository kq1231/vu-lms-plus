/**
 * M5 skin tests. Run against the DEV-mode extension build
 * (.output/chrome-mv3-dev — the build whose content script matches include
 * http://localhost/*) and fixtures served from fixtures/sanitized under real
 * LMS URL paths by scripts/serve-fixtures.mjs.
 *
 * `npm run test:ui` builds prod + dev and runs all e2e tests.
 * Run just these: `npm run test:ui:only -- e2e/skin.test.ts`.
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test, type Page } from '@playwright/test';

import {
  clickFab,
  clickMenuItem,
  htmlClasses,
  launchWithExtension,
  setSkinStorage,
  type ExtensionSession,
} from './helpers';

const extensionPath = fileURLToPath(new URL('../.output/chrome-mv3-dev', import.meta.url));
const BASE = 'http://localhost:4173'; // dev manifest matches http://localhost/* only
const shotsDir = fileURLToPath(new URL('../docs/screenshots', import.meta.url));

let session: ExtensionSession;

test.beforeAll(async () => {
  mkdirSync(shotsDir, { recursive: true });
  session = await launchWithExtension(extensionPath);
  // Skin on (default), dark theme.
  await setSkinStorage(session, { classicView: false, theme: 'dark' });
});

test.afterAll(async () => {
  await session.close();
});

async function goTo(page: Page, lmsPath: string): Promise<void> {
  await page.goto(`${BASE}${lmsPath}`, { waitUntil: 'load' });
}

/** Wait until the floating button (mounted on DOMContentLoaded) is ready. */
async function fabReady(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.querySelector('vlp-floating')?.shadowRoot?.querySelector('.vlp-fab') !=
          null,
      ),
    )
    .toBe(true);
}

test('login page: skin applied and the real form is untouched', async () => {
  const page = await session.context.newPage();
  await goTo(page, '/LMS_LP.aspx');

  const classes = await htmlClasses(page);
  expect(classes).toContain('vlp-skin');
  expect(classes).toContain('vlp-login');
  expect(classes).toContain('vlp-dark');

  const form = await page.evaluate(() => {
    const attrs = (sel: string): Record<string, string | null> => {
      const el = document.querySelector(sel);
      if (!(el instanceof HTMLElement)) return { missing: 'yes' };
      return {
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute('type'),
        name: el.getAttribute('name'),
        id: el.getAttribute('id'),
      };
    };
    return {
      student: attrs('#txtStudentID'),
      password: attrs('#txtPassword'),
      login: attrs('#ibtnLogin'),
      viewstate: attrs('input[name="__VIEWSTATE"]') ?? attrs('#__VIEWSTATE'),
      form: attrs('#ctl00'),
      // No element added by the extension inside the form:
      foreignNodes: document.querySelectorAll('#ctl00 [class^="vlp-"]').length,
    };
  });

  expect(form.student).toEqual({
    tag: 'input',
    type: 'text',
    name: 'txtStudentID',
    id: 'txtStudentID',
  });
  expect(form.password).toEqual({
    tag: 'input',
    type: 'password',
    name: 'txtPassword',
    id: 'txtPassword',
  });
  expect(form.login).toEqual({
    tag: 'input',
    type: 'submit',
    name: 'ibtnLogin',
    id: 'ibtnLogin',
  });
  expect(form.form.tag).toBe('form');
  expect(form.viewstate.tag).toBe('input');
  expect(form.foreignNodes).toBe(0);
  await page.close();
});

test('skin class is applied per page type', async () => {
  const page = await session.context.newPage();
  const cases: Array<[string, string]> = [
    ['/Home.aspx', 'vlp-home'],
    ['/Quiz/QuizList.aspx', 'vlp-quiz-list'],
    ['/Assignments/StudentAssignmentListView.aspx', 'vlp-assignment-list'],
    ['/GDB/Default.aspx', 'vlp-gdb-list'],
    ['/Announcements/AnnouncementsList.aspx', 'vlp-announcements'],
    ['/CourseHome.aspx', 'vlp-course-home'],
  ];
  for (const [lmsPath, pageClass] of cases) {
    await goTo(page, lmsPath);
    const classes = await htmlClasses(page);
    expect(classes, lmsPath).toContain('vlp-skin');
    expect(classes, lmsPath).toContain(pageClass);
  }
  await page.close();
});

test('floating button is present on skinned and unknown pages', async () => {
  const page = await session.context.newPage();
  for (const lmsPath of ['/Quiz/QuizList.aspx', '/GradeBook/GradeBook.aspx']) {
    await goTo(page, lmsPath);
    const hasFab = await page.evaluate(() => {
      return document
        .querySelector('vlp-floating')
        ?.shadowRoot?.querySelector('.vlp-fab') != null;
    });
    expect(hasFab, lmsPath).toBe(true);
  }
  await page.close();
});

test('unknown page gets no skin classes at all', async () => {
  const page = await session.context.newPage();
  await goTo(page, '/GradeBook/GradeBook.aspx');
  const classes = await htmlClasses(page);
  expect(classes).not.toContain('vlp-skin');
  expect(classes).not.toContain('vlp-');
  await page.close();
});

test('Classic view toggle removes the skin class and persists', async () => {
  const page = await session.context.newPage();
  await goTo(page, '/Home.aspx');
  expect(await htmlClasses(page)).toContain('vlp-skin');

  await fabReady(page);
  await clickFab(page);
  await clickMenuItem(page, 'Classic view');
  expect(await htmlClasses(page)).not.toContain('vlp-skin');

  // Persisted: a fresh navigation stays classic.
  await goTo(page, '/Home.aspx');
  expect(await htmlClasses(page)).not.toContain('vlp-skin');

  // And back to skin.
  await fabReady(page);
  await clickFab(page);
  await clickMenuItem(page, 'Classic view');
  await goTo(page, '/Home.aspx');
  expect(await htmlClasses(page)).toContain('vlp-skin');
  await page.close();
});

test('Home overlay shows the dashboard iframe; Classic view drops back', async () => {
  const page = await session.context.newPage();
  await goTo(page, '/Home.aspx');

  await fabReady(page);
  await clickFab(page);
  await clickMenuItem(page, 'Dashboard view');

  // The dashboard extension page loads inside the overlay iframe.
  await expect
    .poll(() => page.frames().some((f) => f.url().includes('dashboard.html')))
    .toBe(true);
  const frame = page.frames().find((f) => f.url().includes('dashboard.html'));
  await frame
    ?.locator('text=Nothing due today')
    .first()
    .waitFor({ timeout: 10_000 });

  // Drop back to the real page, which stayed loaded underneath.
  await page.evaluate(() => {
    const close = document
      .querySelector('vlp-overlay')
      ?.shadowRoot?.querySelector<HTMLButtonElement>('.vlp-overlay__close');
    close?.click();
  });
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document
            .querySelector('vlp-overlay')
            ?.shadowRoot?.querySelector('.vlp-overlay') == null,
      ),
    )
    .toBe(true);
  const stillThere = await page.evaluate(
    () => document.querySelector('[id^="MainContent_gvCourseList_"]') != null,
  );
  expect(stillThere).toBe(true);
  await page.close();
});

test('screenshots: login (dark), home + quiz list (dark and light)', async () => {
  const page = await session.context.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });

  const shot = (name: string) => path.join(shotsDir, name);

  // Fixtures carry no LMS CSS, so the page shell stacks vertically; scroll to
  // the first portlet so the skinned card area is in view.
  async function scrollToContent(): Promise<void> {
    await page.locator('.m-portlet').first().scrollIntoViewIfNeeded();
  }

  await goTo(page, '/LMS_LP.aspx');
  await page.screenshot({ path: shot('m5-login-dark.png') });

  await goTo(page, '/Home.aspx');
  await scrollToContent();
  await page.screenshot({ path: shot('m5-home-dark.png') });

  await goTo(page, '/Quiz/QuizList.aspx');
  await scrollToContent();
  await page.screenshot({ path: shot('m5-quiz-list-dark.png') });

  // Switch the dashboard theme setting to light; the skin follows it.
  await setSkinStorage(session, { classicView: false, theme: 'light' });
  await goTo(page, '/Home.aspx');
  expect(await htmlClasses(page)).toContain('vlp-light');
  await scrollToContent();
  await page.screenshot({ path: shot('m5-home-light.png') });

  await goTo(page, '/Quiz/QuizList.aspx');
  await scrollToContent();
  await page.screenshot({ path: shot('m5-quiz-list-light.png') });

  // Restore the default (dark) for any later test runs.
  await setSkinStorage(session, { classicView: false, theme: 'dark' });
  await page.close();
});
