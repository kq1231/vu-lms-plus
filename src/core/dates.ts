/**
 * Small date helpers for LMS date strings ("Nov 3, 2026") and day math.
 * Pure TS only. All formatting/parsing is done in local time on purpose:
 * the LMS shows campus-local dates without timezones.
 */

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

/** Parse "Nov 3, 2026" (VU LMS format). Returns null when unparseable. */
export function parseLmsDate(input: string): Date | null {
  const m = /^([A-Za-z]{3,})\s+(\d{1,2}),\s*(\d{4})$/.exec(input.trim());
  if (!m) return null;
  const month = MONTHS.findIndex(
    (mo) => mo.toLowerCase() === m[1]!.slice(0, 3).toLowerCase(),
  );
  if (month === -1) return null;
  const day = Number(m[2]);
  const year = Number(m[3]);
  const date = new Date(year, month, day);
  // Guard against rollovers like Feb 30.
  if (date.getMonth() !== month || date.getDate() !== day) return null;
  return date;
}

/** Midnight of the given date, local time. */
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Whole days from `a` to `b` (positive when b is later), based on midnight boundaries. */
export function daysBetween(a: Date, b: Date): number {
  const MS_PER_DAY = 86_400_000;
  const aMs = startOfDay(a).getTime();
  const bMs = startOfDay(b).getTime();
  return Math.round((bMs - aMs) / MS_PER_DAY);
}

/** Format a Date as "Nov 3, 2026" (the LMS's own style). */
export function formatLmsDate(date: Date): string {
  return `${MONTHS[date.getMonth()]!} ${date.getDate()}, ${date.getFullYear()}`;
}
