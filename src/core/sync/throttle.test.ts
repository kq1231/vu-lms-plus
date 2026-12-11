import { describe, expect, it } from 'vitest';

import { canAutoSyncNow, nextAutoSyncAt } from './throttle';

// Fri 2026-12-11, 10:00 local.
const NOW = new Date(2026, 11, 11, 10, 0, 0);

describe('auto-sync throttle', () => {
  it('disables auto-sync entirely when the interval is 0', () => {
    expect(canAutoSyncNow(null, NOW, 0)).toBe(false);
    expect(canAutoSyncNow('2026-12-01T10:00:00', NOW, 0)).toBe(false);
  });

  it('always allows the first sync (no last-finished timestamp)', () => {
    expect(canAutoSyncNow(null, NOW, 180)).toBe(true);
    expect(canAutoSyncNow('not-a-date', NOW, 180)).toBe(true);
  });

  it('blocks within the interval and allows once it has passed', () => {
    const overThreeHoursAgo = '2026-12-11T06:59:59';
    expect(canAutoSyncNow(overThreeHoursAgo, NOW, 180)).toBe(true); // 180 min + 1 s passed
    const anHourAgo = '2026-12-11T09:00:00';
    expect(canAutoSyncNow(anHourAgo, NOW, 180)).toBe(false);
    const exactlyThreeHours = '2026-12-11T07:00:00';
    expect(canAutoSyncNow(exactlyThreeHours, NOW, 180)).toBe(true);
  });

  it('computes the next allowed time', () => {
    expect(nextAutoSyncAt(null, 180)).toBeNull();
    expect(nextAutoSyncAt('2026-12-11T09:00:00', 180)).toEqual(new Date(2026, 11, 11, 12, 0, 0));
    expect(nextAutoSyncAt('2026-12-11T09:00:00', 0)).toBeNull();
  });
});
