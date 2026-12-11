/**
 * Toolbar badge model (plan §6 / M3 c): the number of todo items due within
 * 24 hours, red when any of them is due today, amber otherwise. Pure
 * function; the background applies it to the browser action.
 */
import { daysBetween, parseIsoLocal } from '../dates';
import { dueWithin24h } from '../categorize/buckets';
import type { Item } from '../schemas';

export const BADGE_RED = '#dc2626';
export const BADGE_AMBER = '#f59e0b';

export interface BadgeInfo {
  /** '' when nothing is due (clears the badge). */
  text: string;
  color: string;
}

/** Compute the badge for the current items; text '' clears the badge. */
export function badgeFor(items: Item[], now: Date): BadgeInfo {
  const due = items.filter((item) => dueWithin24h(item, now));
  if (due.length === 0) return { text: '', color: BADGE_RED }; // color unused when text is ''
  const dueToday = due.some(
    (item) => daysBetween(now, parseIsoLocal(item.dueDate) ?? now) <= 0,
  );
  return { text: String(due.length), color: dueToday ? BADGE_RED : BADGE_AMBER };
}
