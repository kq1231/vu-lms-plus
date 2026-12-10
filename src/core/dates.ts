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

const TIME_RE = /\b(\d{1,2}):(\d{2})\s*(AM|PM)?\b/i;
const TIME_TAIL_RE = /\s*\d{1,2}:\d{2}\s*(?:AM|PM)?\s*$/i;

/**
 * Parse an LMS date, optionally with a time of day:
 * "Nov 3, 2026", "Nov 26, 2026 12:00 AM", "Nov 06,2026 05:03 PM" (the LMS
 * sometimes drops the space after the comma). Dates WITHOUT a time are local
 * end-of-day (23:59:59.999): the LMS shows no clock for them, so they stay
 * "due" all day. Returns null when unparseable.
 */
export function parseLmsDateTime(input: string): Date | null {
  // The LMS sometimes drops the space after the comma: "Nov 06,2026 05:03 PM".
  const normalized = input.trim().replace(/,\s*(\d{4})/, ', $1');
  // parseLmsDate is date-only (anchored); strip a trailing time first.
  const date = parseLmsDate(normalized.replace(TIME_TAIL_RE, ''));
  if (!date) return null;
  const t = TIME_RE.exec(normalized);
  if (!t) return endOfDay(date);
  let hours = Number(t[1]);
  const minutes = Number(t[2]);
  const meridiem = t[3]?.toUpperCase();
  if (meridiem === 'PM' && hours !== 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    hours,
    minutes,
    0,
    0,
  );
}

/** Last millisecond of the local day. */
export function endOfDay(date: Date): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    23,
    59,
    59,
    999,
  );
}

/** Local ISO string without timezone suffix ("2026-11-26T12:00:00"). */
export function formatIsoLocal(date: Date): string {
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return (
    `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

/** Parse a local ISO string produced by formatIsoLocal (or plain "YYYY-MM-DD"). */
export function parseIsoLocal(input: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2}))?$/.exec(input.trim());
  if (!m) return null;
  const [, y, mo, d, h = '0', mi = '0', s = '0'] = m;
  return new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s));
}

/** Shift a date by whole days. */
export function addDays(date: Date, days: number): Date {
  const shifted = new Date(date);
  shifted.setDate(shifted.getDate() + days);
  return shifted;
}

/** Midnight of the Monday at or before `date` (weeks run Monday-Sunday). */
export function startOfWeek(date: Date): Date {
  const day = startOfDay(date);
  const offset = (day.getDay() + 6) % 7; // Mon=0 .. Sun=6
  return addDays(day, -offset);
}

/** 1-based week number of `date` within weeks anchored at `semesterStart` (week 1 starts there). */
export function weekNumber(date: Date, semesterStart: Date): number {
  const weeks = daysBetween(startOfWeek(semesterStart), startOfWeek(date)) / 7 + 1;
  return Math.max(1, Math.round(weeks));
}
