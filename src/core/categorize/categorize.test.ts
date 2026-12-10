import { describe, expect, it } from 'vitest';

import type { Item } from '../schemas';
import {
  bucketFor,
  countDueWithin24h,
  dueWithin24h,
  groupByBucket,
  urgencyFor,
} from './buckets';
import { activeItems, archivedItems, isArchived } from './archive';
import { categoryFor, groupByCategory } from './categories';

// Wed 2026-12-09, 10:00 local.
const NOW = new Date(2026, 11, 9, 10, 0, 0);

function item(overrides: Partial<Item> & { dueDate: string; type?: Item['type'] }): Item {
  return {
    id: 'x',
    courseCode: 'CS201',
    type: overrides.type ?? 'assignment',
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

describe('time buckets (Overdue/Today/Tomorrow/This week/Later)', () => {
  it('places dates into the right bucket (Wed 2026-12-09 anchor)', () => {
    // Mon-Sun week: Dec 7..Dec 13.
    expect(bucketFor('2026-12-08T23:59:59', NOW)).toBe('overdue');
    expect(bucketFor('2026-12-09T23:59:59', NOW)).toBe('today');
    expect(bucketFor('2026-12-10T23:59:59', NOW)).toBe('tomorrow');
    expect(bucketFor('2026-12-12T23:59:59', NOW)).toBe('this_week'); // Sat
    expect(bucketFor('2026-12-14T23:59:59', NOW)).toBe('later'); // next Monday
    expect(bucketFor('2026-12-25T12:00:00', NOW)).toBe('later');
  });

  it('groupByBucket sorts within buckets and fills all five keys', () => {
    const items = [
      item({ id: 'a', dueDate: '2026-12-09T18:00:00' }),
      item({ id: 'b', dueDate: '2026-12-09T09:00:00' }),
      item({ id: 'c', dueDate: '2026-12-10T23:59:59' }),
      item({ id: 'd', dueDate: '2026-12-20T23:59:59' }),
      item({ id: 'e', dueDate: '2026-12-01T23:59:59' }),
    ];
    const g = groupByBucket(items, NOW);
    expect(g.overdue.map((i) => i.id)).toEqual(['e']);
    expect(g.today.map((i) => i.id)).toEqual(['b', 'a']); // due-date order
    expect(g.tomorrow.map((i) => i.id)).toEqual(['c']);
    expect(g.later.map((i) => i.id)).toEqual(['d']);
    expect(g.this_week).toEqual([]);
  });
});

describe('urgency and the 24h badge', () => {
  it('due today = critical (red), tomorrow = warning (amber)', () => {
    expect(urgencyFor(item({ dueDate: '2026-12-09T23:59:59' }), NOW)).toBe('critical');
    expect(urgencyFor(item({ dueDate: '2026-12-10T23:59:59' }), NOW)).toBe('warning');
  });

  it('overdue unsubmitted items stay critical; submitted items are none', () => {
    expect(urgencyFor(item({ dueDate: '2026-12-08T23:59:59' }), NOW)).toBe('critical');
    expect(
      urgencyFor(item({ dueDate: '2026-12-08T23:59:59', status: 'submitted' }), NOW),
    ).toBe('none');
  });

  it('anything due within 24 hours is highlighted even across the day boundary', () => {
    // Now Wed 10:00 -> Thu 09:00 (tomorrow) is within 24h; Thu 23:59 is not.
    const in24 = item({ dueDate: '2026-12-10T09:00:00' });
    expect(dueWithin24h(in24, NOW)).toBe(true);
    // Tomorrow-bucket item already flagged warning; within24h also applies.
    expect(urgencyFor(in24, NOW)).toBe('within24h');
    expect(dueWithin24h(item({ dueDate: '2026-12-10T23:59:59' }), NOW)).toBe(false);
    // Clock-based edge: due in 25 hours is not counted.
    expect(dueWithin24h(item({ dueDate: '2026-12-10T11:00:00' }), NOW)).toBe(false);
  });

  it('countDueWithin24h counts only todo items within the window', () => {
    const items = [
      item({ id: '1', dueDate: '2026-12-10T09:00:00' }),
      item({ id: '2', dueDate: '2026-12-10T09:00:00', status: 'submitted' }),
      item({ id: '3', dueDate: '2026-12-13T23:59:59' }),
      item({ id: '4', dueDate: '2026-12-10T11:00:00' }), // 25h out -> excluded
    ];
    expect(countDueWithin24h(items, NOW)).toBe(1);
  });
});

describe('archive rules', () => {
  it('archives submitted items once their due day is over', () => {
    const past = item({ dueDate: '2026-12-08T23:59:59', status: 'submitted' });
    const today = item({ dueDate: '2026-12-09T23:59:59', status: 'submitted' });
    expect(isArchived(past, NOW)).toBe(true);
    // Submitted today while still due today: stays active until tomorrow.
    expect(isArchived(today, NOW)).toBe(false);
  });

  it('archives closed items after a few grace days, not immediately', () => {
    const closed = item({ dueDate: '2026-12-05T23:59:59', status: 'closed' });
    expect(isArchived(closed, NOW, 3)).toBe(true); // 4 days past
    const fresh = item({ dueDate: '2026-12-07T23:59:59', status: 'closed' });
    expect(isArchived(fresh, NOW, 3)).toBe(false); // 2 days past, within grace
  });

  it('never archives open (todo) items, even long overdue', () => {
    expect(isArchived(item({ dueDate: '2026-11-01T23:59:59' }), NOW)).toBe(false);
  });

  it('activeItems/archivedItems split the list; archive view is newest first', () => {
    const items = [
      item({ id: 'old', dueDate: '2026-11-20T23:59:59', status: 'submitted' }),
      item({ id: 'newer', dueDate: '2026-12-06T23:59:59', status: 'submitted' }),
      item({ id: 'open', dueDate: '2026-12-10T23:59:59' }),
    ];
    expect(activeItems(items, NOW).map((i) => i.id)).toEqual(['open']);
    expect(archivedItems(items, NOW).map((i) => i.id)).toEqual(['newer', 'old']);
  });
});

describe('Do / Attend / Exams / Know categories', () => {
  it('maps item types to the four categories', () => {
    expect(categoryFor(item({ type: 'assignment', dueDate: '' }))).toBe('do');
    expect(categoryFor(item({ type: 'quiz', dueDate: '' }))).toBe('do');
    expect(categoryFor(item({ type: 'gdb', dueDate: '' }))).toBe('do');
    expect(categoryFor(item({ type: 'lecture', dueDate: '' }))).toBe('do');
    expect(categoryFor(item({ type: 'lab', dueDate: '' }))).toBe('do');
    expect(categoryFor(item({ type: 'session', dueDate: '' }))).toBe('attend');
    expect(categoryFor(item({ type: 'exam', dueDate: '' }))).toBe('exams');
    expect(categoryFor(item({ type: 'notice', dueDate: '' }))).toBe('know');
  });

  it('groupByCategory buckets a mixed list', () => {
    const groups = groupByCategory([
      item({ type: 'quiz', dueDate: '2026-12-10T23:59:59' }),
      item({ type: 'exam', dueDate: '2026-12-20T23:59:59' }),
      item({ type: 'session', dueDate: '2026-12-10T20:00:00' }),
      item({ type: 'notice', dueDate: '2026-12-09T23:59:59' }),
    ]);
    expect(groups.do).toHaveLength(1);
    expect(groups.exams).toHaveLength(1);
    expect(groups.attend).toHaveLength(1);
    expect(groups.know).toHaveLength(1);
  });
});
