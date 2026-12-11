/**
 * Toolbar badge (M3 c): applied by the background after each sync/course
 * write. Chrome MV3 exposes chrome.action; Firefox MV2 still uses
 * browserAction — the polyfill surface is checked for both here.
 */
import { browser } from 'wxt/browser';

import { badgeFor } from '@/core/sync/badge';
import { listItems } from '@/data/repos';

interface BadgeApi {
  setBadgeText(details: { text: string }): void;
  setBadgeBackgroundColor(details: { color: string }): void;
}

function badgeApi(): BadgeApi | null {
  const b = browser as unknown as { action?: BadgeApi; browserAction?: BadgeApi };
  return b.action ?? b.browserAction ?? null;
}

/** Recompute the badge from the DB and apply it. Never throws. */
export async function updateBadge(now: Date = new Date()): Promise<number> {
  const api = badgeApi();
  if (!api) return 0;
  try {
    const items = await listItems();
    const badge = badgeFor(items, now);
    api.setBadgeText({ text: badge.text });
    api.setBadgeBackgroundColor({ color: badge.color });
    return badge.text === '' ? 0 : Number(badge.text);
  } catch (err) {
    console.warn('[vlp] badge update failed', err);
    return 0;
  }
}
