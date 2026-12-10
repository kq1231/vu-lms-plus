import { describe, expect, it } from 'vitest';

import { daysBetween, formatLmsDate, parseLmsDate, startOfDay } from './dates';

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
