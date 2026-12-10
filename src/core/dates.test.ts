import { describe, expect, it } from 'vitest';

import {
  daysBetween,
  formatLmsDate,
  parseLmsDate,
  startOfDay,
  parseLmsDateTime,
  formatIsoLocal,
  parseIsoLocal,
  startOfWeek,
  weekNumber,
} from './dates';

describe('parseLmsDate', () => {
  it('parses the LMS format "Nov 3, 2026"', () => {
    expect(parseLmsDate('Nov 3, 2026')).toEqual(new Date(2026, 10, 3));
  });

  it('is tolerant of whitespace and single-digit padding variants', () => {
    expect(parseLmsDate('  Dec 31, 2025 ')).toEqual(new Date(2025, 11, 31));
    expect(parseLmsDate('Mar 05, 2027')).toEqual(new Date(2027, 2, 5));
  });

  it('rejects garbage and impossible dates', () => {
    expect(parseLmsDate('2026-11-03')).toBeNull();
    expect(parseLmsDate('Feb 30, 2026')).toBeNull();
    expect(parseLmsDate('')).toBeNull();
    expect(parseLmsDate('Not a date')).toBeNull();
  });
});

describe('startOfDay / daysBetween', () => {
  it('startOfDay zeroes time components', () => {
    const d = startOfDay(new Date(2026, 11, 10, 17, 42, 9, 999));
    expect(d).toEqual(new Date(2026, 11, 10));
  });

  it('daysBetween counts whole days across month boundaries', () => {
    const a = new Date(2026, 10, 28);
    const b = new Date(2026, 11, 3);
    expect(daysBetween(a, b)).toBe(5);
    expect(daysBetween(b, a)).toBe(-5);
  });

  it('daysBetween is 0 for the same day regardless of time', () => {
    expect(daysBetween(new Date(2026, 11, 10, 1, 0), new Date(2026, 11, 10, 23, 0))).toBe(0);
  });
});

describe('formatLmsDate', () => {
  it('round-trips with parseLmsDate', () => {
    const date = new Date(2026, 10, 3);
    expect(parseLmsDate(formatLmsDate(date))).toEqual(date);
  });
});

describe('parseLmsDateTime (M2)', () => {
  it('parses dates with a time of day and keeps it', () => {
    const d = parseLmsDateTime('Nov 26, 2026 12:00 AM');
    expect(d).toEqual(new Date(2026, 10, 26, 0, 0, 0));
    expect(parseLmsDateTime('Nov 27, 2026 11:59 PM')).toEqual(
      new Date(2026, 10, 27, 23, 59, 0),
    );
  });

  it('repairs the missing space: "Nov 06,2026 05:03 PM"', () => {
    expect(parseLmsDateTime('Nov 06,2026 05:03 PM')).toEqual(
      new Date(2026, 10, 6, 17, 3, 0),
    );
  });

  it('treats dates without a time as local end of day', () => {
    expect(parseLmsDateTime('Nov 26, 2026')).toEqual(new Date(2026, 10, 26, 23, 59, 59, 999));
    expect(parseLmsDateTime('Dec 04, 2026')).toEqual(new Date(2026, 11, 4, 23, 59, 59, 999));
  });

  it('returns null for junk', () => {
    expect(parseLmsDateTime('')).toBeNull();
    expect(parseLmsDateTime('not a date')).toBeNull();
  });
});

describe('local ISO round trip (M2)', () => {
  it('formatIsoLocal / parseIsoLocal round-trip without timezone drift', () => {
    const d = new Date(2026, 10, 26, 17, 3, 0);
    const iso = formatIsoLocal(d);
    expect(iso).toBe('2026-11-26T17:03:00');
    expect(parseIsoLocal(iso)).toEqual(d);
    expect(parseIsoLocal('2026-11-26')).toEqual(new Date(2026, 10, 26));
    expect(parseIsoLocal('junk')).toBeNull();
  });
});

describe('week helpers (M2, weeks run Monday-Sunday)', () => {
  it('startOfWeek lands on Monday', () => {
    // Sat 2026-12-12 -> Mon 2026-12-07; Wed 2026-10-14 -> Mon 2026-10-12.
    expect(startOfWeek(new Date(2026, 11, 12))).toEqual(new Date(2026, 11, 7));
    expect(startOfWeek(new Date(2026, 9, 14))).toEqual(new Date(2026, 9, 12));
    expect(startOfWeek(new Date(2026, 9, 12)).getDay()).toBe(1);
  });

  it('weekNumber anchors week 1 at the semester start week', () => {
    const start = new Date(2026, 9, 12); // Mon 12 Oct 2026
    expect(weekNumber(new Date(2026, 9, 12), start)).toBe(1);
    expect(weekNumber(new Date(2026, 9, 18), start)).toBe(1);
    expect(weekNumber(new Date(2026, 9, 19), start)).toBe(2);
    expect(weekNumber(new Date(2026, 11, 9), start)).toBe(9);
  });
});
