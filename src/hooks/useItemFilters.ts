/**
 * The selected filter chips. Each page keeps its OWN selection (picking a
 * course on the Dashboard says nothing about Deadlines), and a page's
 * selection survives navigating away and back: it lives here, in memory,
 * for as long as the dashboard tab is open (a reload clears it).
 */
import { useSyncExternalStore } from 'react';

import { NO_FILTERS, toggleFilter, type ItemFilters } from '@/core/categorize/filters';

export type FilterPage = 'dashboard' | 'deadlines' | 'archive' | 'inbox';

const selections: Record<string, ItemFilters> = {};
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Replace one page's selection (used when a page sends the student elsewhere pre-filtered). */
export function setPageFilters(page: FilterPage, filters: ItemFilters): void {
  selections[page] = filters;
  emit();
}

export interface ItemFilterActions {
  toggle(group: keyof ItemFilters, value: string): void;
  clear(): void;
}

export function useItemFilters(page: FilterPage): ItemFilters & ItemFilterActions {
  // Subscribing to one page's selection only: another page's chips changing must not re-render this one.
  const current = useSyncExternalStore(subscribe, () => selections[page] ?? NO_FILTERS);
  return {
    ...current,
    toggle: (group, value) => setPageFilters(page, toggleFilter(current, group, value)),
    clear: () => setPageFilters(page, NO_FILTERS),
  };
}
