import { describe, expect, it } from 'vitest';

import type { Item } from '../schemas';
import { NO_FILTERS, filterItems, isFiltering, outcomeOf, toggleFilter } from './filters';

const now = new Date('2026-12-12T12:00:00');

function item(partial: Partial<Item>): Item {
  return {
    id: partial.id ?? 'x',
    courseCode: 'CS101',
    type: 'quiz',
    title: 'Quiz',
    normalizedTitle: 'quiz',
    dueDate: '2026-12-20T23:59:59',
    status: 'todo',
    source: 'lms',
    dateHistory: [],
    firstSeen: '',
    lastSeen: '',
    ...partial,
  };
}

describe('outcomeOf', () => {
  it('submitted beats everything; a passed deadline or a closed item is missed; the rest is open', () => {
    expect(outcomeOf(item({ status: 'submitted', dueDate: '2026-12-01T23:59:59' }), now)).toBe('submitted');
    expect(outcomeOf(item({ dueDate: '2026-12-01T23:59:59' }), now)).toBe('missed');
    expect(outcomeOf(item({ status: 'closed' }), now)).toBe('missed');
    expect(outcomeOf(item({}), now)).toBe('open');
  });
});

describe('filterItems', () => {
  const items = [
    item({ id: 'open-quiz', courseCode: 'CS101', type: 'quiz' }),
    item({ id: 'missed-a', courseCode: 'CS201', type: 'assignment', dueDate: '2026-12-01T23:59:59' }),
    item({ id: 'done-g', courseCode: 'CS101', type: 'gdb', status: 'submitted' }),
  ];

  it('no chips means everything, and is not "filtering"', () => {
    expect(filterItems(items, NO_FILTERS, now)).toEqual(items);
    expect(isFiltering(NO_FILTERS)).toBe(false);
  });

  it('matches every selected group, several chips in a group being OR', () => {
    expect(filterItems(items, { courses: ['CS101'], types: ['quiz', 'gdb'], outcomes: [] }, now).map((i) => i.id)).toEqual([
      'open-quiz',
      'done-g',
    ]);
    expect(filterItems(items, { ...NO_FILTERS, outcomes: ['missed'] }, now).map((i) => i.id)).toEqual(['missed-a']);
    expect(filterItems(items, { ...NO_FILTERS, types: ['assignment'], outcomes: ['open'] }, now)).toEqual([]);
  });

  it('toggleFilter flips one chip and leaves the rest', () => {
    let filters = NO_FILTERS;
    filters = toggleFilter(filters, 'courses', 'CS101');
    filters = toggleFilter(filters, 'courses', 'CS201');
    expect(filters.courses).toEqual(['CS101', 'CS201']);
    expect(toggleFilter(filters, 'courses', 'CS101').courses).toEqual(['CS201']);
    expect(toggleFilter(filters, 'types', 'quiz').types).toEqual(['quiz']);
    expect(isFiltering(filters)).toBe(true);
  });
});
