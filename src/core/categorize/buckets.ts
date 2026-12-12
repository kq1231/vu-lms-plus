/**
 * Time buckets and urgency for the Deadlines/Today views (plan §6).
 * Weeks run Monday-Sunday. All comparisons are local-time day boundaries;
 * LMS dates without a time of day are end-of-day, so "due today" holds all day.
 */
import { daysBetween, parseIsoLocal, startOfDay } from '../dates';
import type { Item } from '../schemas';

export type TimeBucket = 'overdue' | 'today' | 'tomorrow' | 'this_week' | 'later';

/** The bucket for one due date (ISO local) relative to `now`. */
export function bucketFor(dueDate: string, now: Date): TimeBucket {
  const due = parseIsoLocal(dueDate) ?? now;
  const days = daysBetween(now, due);
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  // Within the current Monday-Sunday week (and after tomorrow).
  const nowDay = startOfDay(now);
  const weekEnd = new Date(nowDay);
  weekEnd.setDate(weekEnd.getDate() + (6 - ((nowDay.getDay() + 6) % 7)));
  if (due <= weekEnd) return 'this_week';
  return 'later';
}

/** Group items into the five buckets; order inside a bucket is by due date. */
export function groupByBucket(
  items: Item[],
  now: Date,
): Record<TimeBucket, Item[]> {
  const groups: Record<TimeBucket, Item[]> = {
    overdue: [],
    today: [],
    tomorrow: [],
    this_week: [],
    later: [],
  };
  for (const item of items) {
    groups[bucketFor(item.dueDate, now)].push(item);
  }
  for (const list of Object.values(groups)) {
    list.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }
  return groups;
}

/**
 * Whether an item has opened. By whole days: the LMS gives most start dates
 * without a clock time (stored as end of day), so it counts as open all that
 * day. No start date at all means it is open.
 */
export function hasStarted(item: Item, now: Date): boolean {
  const start = item.startDate ? parseIsoLocal(item.startDate) : null;
  return !start || daysBetween(now, start) <= 0;
}

export type Urgency = 'critical' | 'warning' | 'within24h' | 'normal' | 'none';

/**
 * Urgency: due today (or already overdue, unhandled) = critical/red,
 * tomorrow = amber/warning, anything due within 24 h = highlighted,
 * finished items and ones not open yet = none.
 */
export function urgencyFor(item: Item, now: Date): Urgency {
  if (item.status !== 'todo') return 'none';
  if (!hasStarted(item, now)) return 'none';
  const days = daysBetween(now, parseIsoLocal(item.dueDate) ?? now);
  if (days <= 0) return 'critical'; // overdue or today
  // Within 24 h (clock time) beats the day-based amber: it is the tightest window.
  if (dueWithin24h(item, now)) return 'within24h';
  if (days === 1) return 'warning';
  return 'normal';
}

/** Todo item due within the next 24 hours (clock time, not day boundary). */
export function dueWithin24h(item: Item, now: Date): boolean {
  if (item.status !== 'todo' || !hasStarted(item, now)) return false;
  const due = parseIsoLocal(item.dueDate);
  if (!due) return false;
  const ms = due.getTime() - now.getTime();
  return ms > 0 && ms <= 24 * 60 * 60 * 1000;
}

/** The toolbar badge: how many todo items fall due within 24 hours. */
export function countDueWithin24h(items: Item[], now: Date): number {
  return items.filter((item) => dueWithin24h(item, now)).length;
}
