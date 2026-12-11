/**
 * "Open in LMS" (KEEP 6). The dashboard asks the background to load
 * Home.aspx#vlp=<command>; this module reads the command, finds the course's
 * row on the real Home page and CLICKS the real button, so the native LMS
 * page loads exactly as if the student clicked it. Only read-only navigation
 * controls are ever clicked (never a submit/upload/attempt button).
 */
import { browser } from 'wxt/browser';

import { parseHome } from '@/core/parsers/home';
import type { PDocument } from '@/core/dom';
import { decodeOpenPageCommand, type LmsPageKind } from '@/core/sync/protocol';

/** Home control id base for each openable page (real ids from M0 findings). */
const CONTROL_BASE: Partial<Record<LmsPageKind, string>> = {
  courseHome: 'ibtnCourseHome',
  quizzes: 'ibtnQuizzes',
  assignments: 'ibtnAssignments',
  gdb: 'ibtnGDB',
  announcements: 'ibtnnnouncements_11',
};
const GRID_PREFIX = 'MainContent_gvCourseList_';
/** Give an auto-sync that already started time to finish before navigating. */
const MAX_WAIT_FOR_SYNC_MS = 20_000;

function whenDomReady(): Promise<void> {
  if (document.readyState === 'loading') {
    return new Promise((resolve) => document.addEventListener('DOMContentLoaded', () => resolve(), { once: true }));
  }
  return Promise.resolve();
}

/** True while a sync is running in any tab (the page must not navigate away then). */
async function syncRunning(): Promise<boolean> {
  try {
    const stored = await browser.storage.local.get('syncState');
    return (stored['syncState'] as { status?: string } | undefined)?.status === 'running';
  } catch {
    return false;
  }
}

async function waitForSyncIdle(): Promise<void> {
  const deadline = Date.now() + MAX_WAIT_FOR_SYNC_MS;
  while (Date.now() < deadline && (await syncRunning())) {
    await new Promise((resolve) => window.setTimeout(resolve, 500));
  }
}

/** Handle a `#vlp=` command on Home; resolves once the button was clicked (or skipped). */
export async function runOpenPageCommand(): Promise<boolean> {
  const command = decodeOpenPageCommand(location.hash);
  if (!command || !/\/Home\.aspx$/i.test(location.pathname)) return false;
  // Drop the command at once so a reload never repeats the click.
  history.replaceState(null, '', location.pathname + location.search);
  await whenDomReady();
  await waitForSyncIdle();

  const result = parseHome(document as unknown as PDocument);
  if (result.outcome !== 'ok') return false;
  const row = result.data.findIndex((course) => course.code.toUpperCase() === command.c.toUpperCase());
  if (row < 0) return false;
  const header = document.getElementById(`${GRID_PREFIX}ibtnCourseHome_${row}`);
  if (command.k === 'home') {
    // "Open the course" without leaving Home: bring its card into view.
    header?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return header !== null;
  }
  const base = CONTROL_BASE[command.k];
  const element = base ? document.getElementById(`${GRID_PREFIX}${base}_${row}`) : null;
  if (!element || (element as HTMLInputElement).disabled) return false;
  // Let WebForms finish wiring its handlers before the real click.
  await new Promise((resolve) => window.setTimeout(resolve, 300));
  element.click();
  return true;
}
