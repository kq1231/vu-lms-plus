import { describe, expect, it } from 'vitest';

import {
  AnnouncementSchema,
  CourseSchema,
  DEFAULT_SETTINGS,
  ItemSchema,
  SettingsSchema,
} from './schemas';

const sampleItem = {
  id: 'quiz-1234',
  courseCode: 'CS201',
  type: 'quiz',
  title: 'Quiz 2',
  normalizedTitle: 'quiz 2',
  dueDate: '2026-12-15',
  status: 'todo',
  source: 'lms',
  dateHistory: [{ from: '2026-12-12', to: '2026-12-15', changedAt: '2026-12-10' }],
  firstSeen: '2026-12-01',
  lastSeen: '2026-12-10',
};

describe('ItemSchema', () => {
  it('accepts and round-trips a valid sample item', () => {
    const parsed = ItemSchema.parse(sampleItem);
    expect(parsed).toEqual(sampleItem);
    // Round-trip: re-validate the parsed output.
    expect(ItemSchema.parse(parsed)).toEqual(parsed);
  });

  it('rejects an unknown type and a missing dueDate', () => {
    expect(ItemSchema.safeParse({ ...sampleItem, type: 'party' }).success).toBe(false);
    const { dueDate: _drop, ...rest } = sampleItem;
    expect(ItemSchema.safeParse(rest).success).toBe(false);
  });
});

describe('CourseSchema', () => {
  it('validates a course with lecture counters', () => {
    expect(
      CourseSchema.safeParse({
        code: 'CS201',
        name: 'Data Structures',
        colorHex: '#6366f1',
        mode: 'weekly3',
        lecturesTotal: 45,
        lecturesOpened: 30,
        lecturesDone: 12,
      }).success,
    ).toBe(true);
  });

  it('rejects a bad colorHex', () => {
    expect(
      CourseSchema.safeParse({
        code: 'CS201',
        name: 'X',
        colorHex: 'indigo',
        mode: 'manual',
      }).success,
    ).toBe(false);
  });
});

describe('AnnouncementSchema / SettingsSchema', () => {
  it('validates an announcement', () => {
    expect(
      AnnouncementSchema.safeParse({
        id: 'ann-1',
        courseCode: 'CS201',
        title: 'Midterm schedule',
        postedDate: '2026-12-09',
        body: 'Midterms start Monday.',
        hash: 'abc123',
        state: 'new',
      }).success,
    ).toBe(true);
  });

  it('accepts the shipped default settings', () => {
    expect(SettingsSchema.safeParse(DEFAULT_SETTINGS).success).toBe(true);
  });
});
