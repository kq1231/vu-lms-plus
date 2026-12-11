/**
 * Tab messaging for the background (M3 c): send a command to a registered
 * LMS tab and prune registrations whose tab is gone (no "tabs" permission —
 * tabs.sendMessage/tabs.create need none).
 */
import { browser } from 'wxt/browser';

import { encodeOpenPageCommand, type LmsPageKind } from '@/core/sync/protocol';

import { forgetTab, originOfTab, registeredTabIds } from './lmsTabs';

/** Send to one tab; false when the tab has no content script (stale). */
export async function sendToTab(tabId: number, message: unknown): Promise<unknown | false> {
  try {
    return await browser.tabs.sendMessage(tabId, message);
  } catch {
    await forgetTab(tabId);
    return false;
  }
}

/**
 * Try every registered tab (oldest registration first) until one answers.
 * Returns the reply, or null when no live LMS tab exists.
 */
export async function sendToAnyLmsTab(message: unknown): Promise<{ tabId: number; reply: unknown } | null> {
  for (const tabId of await registeredTabIds()) {
    const reply = await sendToTab(tabId, message);
    if (reply !== false) return { tabId, reply };
  }
  return null;
}

/** Open the LMS Home in a new tab (also used for the sign-in flow). */
export async function openLmsTab(url = 'https://vulms.vu.edu.pk/Home.aspx'): Promise<number | null> {
  try {
    const tab = await browser.tabs.create({ url, active: true });
    return tab.id ?? null;
  } catch (err) {
    console.warn('[vlp] could not open LMS tab', err);
    return null;
  }
}

/**
 * "Open in LMS": load the Home page of a registered LMS tab (the newest one)
 * with a hash command, so its content script clicks the real button of that
 * course. Opens a new LMS tab when none is registered. Read-only navigation.
 */
export async function openLmsPage(courseCode: string, kind: LmsPageKind): Promise<{ ok: boolean }> {
  const command = encodeOpenPageCommand({ c: courseCode, k: kind });
  const ids = await registeredTabIds();
  for (const tabId of ids.reverse()) {
    const base = `${await originOfTab(tabId)}/Home.aspx`;
    try {
      await browser.tabs.update(tabId, { url: `${base}${command}`, active: true });
      return { ok: true };
    } catch {
      await forgetTab(tabId);
    }
  }
  try {
    await browser.tabs.create({ url: `https://vulms.vu.edu.pk/Home.aspx${command}`, active: true });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
