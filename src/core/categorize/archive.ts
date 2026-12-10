/**
 * Archive rules (plan §6): an item moves to the Archive when it is submitted
 * and past, or closed for more than a few days. Open (todo) items are never
 * archived — the student can still act on them. Replaces the old "History"
 * tab's endless list.
 */
import { daysBetween, parseIsoLocal } from '../dates';
import type { Item } from '../schemas';

/** Default grace period a closed item stays visible before archiving. */
export const ARCHIVE_GRACE_DAYS = 3;

export function isArchived(item: Item, now: Date, graceDays = ARCHIVE_GRACE_DAYS): boolean {
  const due = parseIsoLocal(item.dueDate);
  if (!due) return false;
  // Submitted and past (the due day is over).
  if (item.status === 'submitted' && daysBetween(now, due) < 0) return true;
  // Closed and more than a few days past.
  if (item.status === 'closed' && daysBetween(now, due) < -graceDays) return true;
  return false;
}

/** Non-archived items, oldest-first-free: kept in due-date order by callers. */
export function activeItems(items: Item[], now: Date, graceDays = ARCHIVE_GRACE_DAYS): Item[] {
  return items.filter((item) => !isArchived(item, now, graceDays));
}

/** Items for the Archive view, newest due date first. */
export function archivedItems(items: Item[], now: Date, graceDays = ARCHIVE_GRACE_DAYS): Item[] {
  return items
    .filter((item) => isArchived(item, now, graceDays))
    .sort((a, b) => b.dueDate.localeCompare(a.dueDate));
}
