/**
 * Registry of live LMS tabs (M3 c): each content-script load announces
 * itself (vlp/content-ready) and the background records `sender.tab.id`.
 * Kept in browser.storage.local so a service-worker restart does not lose
 * it; stale entries are pruned by the send-probe in ipc.ts. Avoids the
 * "tabs" permission (query-by-URL would need it).
 */
import { browser } from 'wxt/browser';

import { ContentReadyMessageSchema } from '@/core/sync/protocol';

const KEY = 'lmsTabs';
const ORIGIN_KEY = 'lmsOrigin';

interface TabEntry {
  pathname: string;
  at: string;
  /** Origin of the LMS tab (the dev mock runs on localhost). */
  origin?: string;
}

async function readAll(): Promise<Record<number, TabEntry>> {
  try {
    const stored = await browser.storage.local.get(KEY);
    const raw = stored[KEY];
    if (raw && typeof raw === 'object') {
      const out: Record<number, TabEntry> = {};
      for (const [tabId, entry] of Object.entries(raw as Record<string, TabEntry>)) {
        const id = Number(tabId);
        if (Number.isInteger(id) && entry && typeof entry.pathname === 'string') {
          out[id] = { pathname: entry.pathname, at: entry.at, origin: entry.origin };
        }
      }
      return out;
    }
  } catch {
    // storage unavailable: registry stays empty.
  }
  return {};
}

async function writeAll(entries: Record<number, TabEntry>): Promise<void> {
  await browser.storage.local.set({ [KEY]: entries });
}

/** Record a content-script registration (from sender.tab). */
export async function registerLmsTab(
  rawMessage: unknown,
  tabId: number | undefined,
  origin?: string,
): Promise<void> {
  const message = ContentReadyMessageSchema.safeParse(rawMessage);
  if (!message.success || tabId === undefined) return;
  const entries = await readAll();
  entries[tabId] = {
    pathname: message.data.pathname,
    at: new Date().toISOString(),
    origin: origin && /^https?:[/][/]./.test(origin) ? origin : undefined,
  };
  if (entries[tabId].origin) await browser.storage.local.set({ [ORIGIN_KEY]: entries[tabId].origin });
  await writeAll(entries);
}

/**
 * Origin to open the LMS on: the last one a content script registered from,
 * else the real LMS. Never assumes the real site while a dev mock was used.
 */
export async function lastKnownOrigin(): Promise<string> {
  try {
    const stored = await browser.storage.local.get(ORIGIN_KEY);
    const origin = stored[ORIGIN_KEY];
    if (typeof origin === 'string' && /^https?:[/][/]./.test(origin)) return origin;
  } catch {
    // storage unavailable: fall through to the default
  }
  return 'https://vulms.vu.edu.pk';
}

/** Origin recorded for one registered tab; falls back to the last known one. */
export async function originOfTab(tabId: number): Promise<string> {
  const entry = (await readAll())[tabId];
  return entry?.origin ?? lastKnownOrigin();
}

/** All registered tab ids (any LMS page). */
export async function registeredTabIds(): Promise<number[]> {
  return Object.keys(await readAll())
    .map(Number)
    .sort((a, b) => a - b);
}

export async function forgetTab(tabId: number): Promise<void> {
  const entries = await readAll();
  if (!(tabId in entries)) return;
  delete entries[tabId];
  await writeAll(entries);
}
