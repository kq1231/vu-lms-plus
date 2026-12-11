import { describe, expect, it } from 'vitest';

import { BADGE_AMBER, BADGE_RED, badgeFor } from './badge';
import type { Item } from '../schemas';

// Wed 2026-12-09, 10:00 local.
const NOW = new Date(2026, 11, 9, 10, 0, 0);

function item(overrides: Partial<Item> & { dueDate: string }): Item {
  return {
    id: 'x',
    courseCode: 'CS201',
    type: 'assignment',
    title: 'T',
    normalizedTitle: 't',
    status: 'todo',
    source: 'lms',
    dateHistory: [],
    firstSeen: '2026-12-01T00:00:00',
    lastSeen: '2026-12-01T00:00:00',
    ...overrides,
  };
}

describe('toolbar badge', () => {
  it('counts todo items due within 24 h', () => {
    const items = [
      item({ id: '1', dueDate: '2026-12-10T09:00:00' }), // within 24 h
      item({ id: '2', dueDate: '2026-12-10T09:00:00', status: 'submitted' }), // done
      item({ id: '3', dueDate: '2026-12-13T23:59:59' }), // too far out
    ];
    expect(badgeFor(items, NOW)).toEqual({ text: '1', color: BADGE_AMBER });
  });

  it('is red when a counted item is due today', () => {
    const items = [
      item({ id: '1', dueDate: '2026-12-09T18:00:00' }),
      item({ id: '2', dueDate: '2026-12-10T09:00:00' }),
    ];
    expect(badgeFor(items, NOW)).toEqual({ text: '2', color: BADGE_RED });
  });

  it('is empty when nothing is due soon', () => {
    const items = [
      item({ id: '1', dueDate: '2026-12-20T09:00:00' }),
      item({ id: '2', dueDate: '2026-12-10T11:00:00' }), // 25 h out
    ];
    expect(badgeFor(items, NOW).text).toBe('');
  });
});
