/**
 * Filter chips for item lists (Dashboard, Deadlines, Archive): which courses,
 * which kinds of activity, and how things stand (still open, submitted, or
 * missed = the deadline passed without a submission). Pure functions; the
 * selected chips live in hooks/useItemFilters so every page shares them.
 */
import type { Item, ItemType } from '../schemas';
import { parseIsoLocal } from '../dates';

export type Outcome = 'open' | 'submitted' | 'missed';

export const OUTCOME_LABEL: Record<Outcome, string> = {
  open: 'Open',
  submitted: 'Submitted',
  missed: 'Missed',
};

export const ITEM_TYPE_LABEL: Record<ItemType, string> = {
  assignment: 'Assignments',
  quiz: 'Quizzes',
  gdb: 'GDBs',
  exam: 'Exams',
  session: 'Sessions',
  lecture: 'Lectures',
  lab: 'Labs',
  notice: 'Notices',
};

/** How an item stands right now. */
export function outcomeOf(item: Item, now: Date): Outcome {
  if (item.status === 'submitted') return 'submitted';
  const due = parseIsoLocal(item.dueDate);
  if (item.status === 'closed' || (due !== null && due.getTime() < now.getTime())) return 'missed';
  return 'open';
}

export interface ItemFilters {
  /** Empty = every course. */
  courses: string[];
  types: ItemType[];
  outcomes: Outcome[];
}

export const NO_FILTERS: ItemFilters = { courses: [], types: [], outcomes: [] };

export function isFiltering(filters: ItemFilters): boolean {
  return filters.courses.length + filters.types.length + filters.outcomes.length > 0;
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];
}

export function toggleFilter(filters: ItemFilters, group: keyof ItemFilters, value: string): ItemFilters {
  return { ...filters, [group]: toggle(filters[group] as string[], value) } as ItemFilters;
}

/** Items matching every selected chip; an empty group matches everything. */
export function filterItems(items: Item[], filters: ItemFilters, now: Date): Item[] {
  return items.filter(
    (item) =>
      (filters.courses.length === 0 || filters.courses.includes(item.courseCode)) &&
      (filters.types.length === 0 || filters.types.includes(item.type)) &&
      (filters.outcomes.length === 0 || filters.outcomes.includes(outcomeOf(item, now))),
  );
}
