import { describe, expect, it } from 'vitest';

import type { ParsedItem } from '../parsers/models';
import { hashText } from '../hash';
import { normalizeTitle, type Announcement, type Item } from '../schemas';
import { mergeAnnouncements, mergeParsedItems } from './rules';

const NOW = new Date(2026, 11, 10, 9, 0, 0);
const NOW_ISO = NOW.toISOString();

function parsedRow(overrides: Partial<ParsedItem> = {}): ParsedItem {
  const title = overrides.title ?? 'Assignment No. 1';
  return {
    courseCode: 'CS201',
    type: 'assignment',
    title,
    normalizedTitle: normalizeTitle(title),
    dueDate: '2026-11-26T23:59:59',
    status: 'todo',
    ...overrides,
  };
}

function existingItem(overrides: Partial<Item> = {}): Item {
  return {
    id: 'CS201:assignment:assignment-no-1',
    courseCode: 'CS201',
    type: 'assignment',
    title: 'Assignment No. 1',
    normalizedTitle: 'assignment no 1',
    dueDate: '2026-11-26T23:59:59',
    status: 'todo',
    source: 'lms',
    dateHistory: [],
    firstSeen: '2026-11-20T09:00:00.000Z',
    lastSeen: '2026-11-20T09:00:00.000Z',
    ...overrides,
  };
}

describe('mergeParsedItems — plan §4.3 rules', () => {
  it('upserts by (course, type, normalizedTitle): same title merges, different becomes new', () => {
    const existing = [existingItem()];
    const incoming = [
      parsedRow(), // same key -> merge
      parsedRow({ title: 'Assignment No. 2', dueDate: '2026-12-28T23:59:59' }), // new
    ];
    const r = mergeParsedItems(existing, incoming, NOW);
    expect(r.items).toHaveLength(2);
    expect(r.added).toHaveLength(1);
    expect(r.items.find((i) => i.title === 'Assignment No. 1')!.id).toBe(existing[0]!.id);
  });

  it('refreshes dates, marks and result on every sync', () => {
    const existing = [existingItem({ marks: 20, result: 18 })];
    const incoming = [
      parsedRow({ dueDate: '2026-11-30T23:59:59', marks: 25, result: undefined }),
    ];
    const r = mergeParsedItems(existing, incoming, NOW);
    const item = r.items[0]!;
    expect(item.dueDate).toBe('2026-11-30T23:59:59');
    expect(item.marks).toBe(25);
    // The LMS no longer shows a result -> keep the last known one, never wipe.
    expect(item.result).toBe(18);
  });

  it('CHANGED DATE: appends to dateHistory once, with no silent duplicates', () => {
    const existing = [existingItem()];
    const moved = [parsedRow({ dueDate: '2026-11-30T23:59:59' })];
    const first = mergeParsedItems(existing, moved, NOW);
    expect(first.dateChanges).toEqual([
      {
        id: existing[0]!.id,
        title: 'Assignment No. 1',
        from: '2026-11-26T23:59:59',
        to: '2026-11-30T23:59:59',
      },
    ]);
    expect(first.items[0]!.dateHistory).toEqual([
      { from: '2026-11-26T23:59:59', to: '2026-11-30T23:59:59', changedAt: NOW_ISO },
    ]);

    // Re-sync with the same data: no new history entry.
    const second = mergeParsedItems(first.items, moved, NOW);
    expect(second.dateChanges).toHaveLength(0);
    expect(second.items[0]!.dateHistory).toHaveLength(1);

    // A second, different move appends again (visible drift).
    const third = mergeParsedItems(second.items, [parsedRow({ dueDate: '2026-12-02T23:59:59' })], NOW);
    expect(third.items[0]!.dateHistory).toHaveLength(2);
  });

  it('DONE -> PENDING is blocked: submitted stays submitted and is reported', () => {
    const existing = [
      existingItem({ status: 'submitted', result: 20, id: 'x', normalizedTitle: 'assignment no 1' }),
    ];
    const incoming = [parsedRow({ status: 'todo' })];
    const r = mergeParsedItems(existing, incoming, NOW);
    expect(r.items[0]!.status).toBe('submitted');
    expect(r.blockedDowngrades).toHaveLength(1);
    expect(r.blockedDowngrades[0]!.incoming).toBe('todo');
    // closed -> submitted (late grading) is still allowed.
    const closed = [existingItem({ status: 'closed' })];
    const promoted = mergeParsedItems(closed, [parsedRow({ status: 'submitted' })], NOW);
    expect(promoted.items[0]!.status).toBe('submitted');
  });

  it('MISSING COURSE: incoming=[] leaves existing data untouched (no wipe)', () => {
    const existing = [existingItem(), existingItem({ id: 'CS101:quiz:quiz-1', courseCode: 'CS101', type: 'quiz', title: 'Quiz 1', normalizedTitle: 'quiz 1' })];
    const r = mergeParsedItems(existing, [], NOW);
    expect(r.items).toHaveLength(2);
    expect(r.items).toEqual(existing);
    expect(r.dateChanges).toHaveLength(0);
    expect(r.added).toHaveLength(0);
  });

  it('new assignments get firstSeen = now (their opening date)', () => {
    const r = mergeParsedItems([], [parsedRow()], NOW);
    expect(r.items[0]!.firstSeen).toBe(NOW_ISO);
    expect(r.items[0]!.lastSeen).toBe(NOW_ISO);
    expect(r.items[0]!.dateHistory).toEqual([]);
  });

  it('duplicate incoming rows are dropped and reported, never double-stored', () => {
    const r = mergeParsedItems([], [parsedRow(), parsedRow({ status: 'submitted' })], NOW);
    expect(r.items).toHaveLength(1);
    expect(r.duplicates).toHaveLength(1);
  });

  it('title normalization merges case/punctuation variants into one item', () => {
    const existing = [existingItem()];
    const variant = [parsedRow({ title: 'ASSIGNMENT  no. 1' })];
    const r = mergeParsedItems(existing, variant, NOW);
    expect(r.added).toHaveLength(0);
    expect(r.items).toHaveLength(1);
  });
});

describe('mergeAnnouncements', () => {
  const base: Announcement = {
    id: '237286',
    courseCode: 'CS101',
    title: 'Extension in Quiz 3',
    postedDate: '2026-12-04T23:59:59',
    body: 'Deadline extended.',
    links: [],
    hash: hashText('Extension in Quiz 3\nDeadline extended.'),
    state: 'new',
  };

  it('adds new announcements with a content hash and state new', () => {
    const r = mergeAnnouncements([], [
      { itemId: '237286', courseCode: 'CS101', title: 'Extension in Quiz 3', postedDate: '2026-12-04T23:59:59', body: 'Deadline extended.' },
    ]);
    expect(r.added).toEqual(['237286']);
    expect(r.announcements[0]!.hash).not.toBe('');
    expect(r.announcements[0]!.state).toBe('new');
  });

  it('keeps processed state when content is unchanged; resets when it changed', () => {
    const processed: Announcement = { ...base, state: 'processed', processedAt: NOW_ISO };
    const same = mergeAnnouncements([processed], [
      { itemId: '237286', courseCode: 'CS101', title: 'Extension in Quiz 3', postedDate: '2026-12-04T23:59:59', body: 'Deadline extended.' },
    ]);
    expect(same.changed).toHaveLength(0);
    expect(same.announcements[0]!.state).toBe('processed');

    const edited = mergeAnnouncements([processed], [
      { itemId: '237286', courseCode: 'CS101', title: 'Extension in Quiz 3', postedDate: '2026-12-04T23:59:59', body: 'Deadline extended AGAIN.' },
    ]);
    expect(edited.changed).toEqual(['237286']);
    expect(edited.announcements[0]!.state).toBe('new');
  });

  it('does not delete announcements that vanished from the page', () => {
    const r = mergeAnnouncements([base], []);
    expect(r.announcements).toEqual([base]);
  });
});
