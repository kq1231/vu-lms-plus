/**
 * Lecture pacing (plan §6). Defaults are exactly that — every number is
 * editable per course; overrides live in the Course record (pacingSource
 * 'edited'). Pure functions only.
 *
 * - weekly3 ("standard"): 3 lectures a week, one on each study day.
 * - weekly1 ("labs"): 1 lecture a week.
 * - accordion ("short-video"): the week's video count divided by the study
 *   days, rounded up and spread (15/3 -> 5,5,5; 14/3 -> 5,5,4), capped by
 *   dailyCap (default 5) — overflow spills onto extra days, never over cap.
 * - manual: nothing computed.
 */
import type { Course, CourseMode } from '../schemas';

export interface PacingConfig {
  mode: CourseMode;
  /** JS weekdays (0=Sun..6=Sat) the student studies this course. */
  studyDays: number[];
  /** Max lectures per day. */
  dailyCap: number;
  /** Lectures per week for weekly3/weekly1; undefined for accordion/manual. */
  weeklyTarget: number | null;
}

export const DEFAULT_STUDY_DAYS = [1, 3, 5]; // Mon, Wed, Fri
export const DEFAULT_DAILY_CAP = 5;
export const DEFAULT_TOTALS: Record<CourseMode, number | null> = {
  weekly3: 45,
  weekly1: 16,
  accordion: null, // revealed week by week
  manual: null,
};

/** Resolve a course's pacing with the plan's defaults for anything unset. */
export function resolvePacing(course: Partial<Course> & { mode?: CourseMode }): PacingConfig {
  const mode = course.mode ?? 'weekly3';
  return {
    mode,
    studyDays: course.studyDays && course.studyDays.length > 0 ? course.studyDays : DEFAULT_STUDY_DAYS,
    dailyCap: course.dailyCap && course.dailyCap > 0 ? course.dailyCap : DEFAULT_DAILY_CAP,
    weeklyTarget: course.weeklyTarget ?? (mode === 'weekly3' ? 3 : mode === 'weekly1' ? 1 : null),
  };
}

/**
 * Spread `total` lectures over `days` study days, rounding up early days and
 * respecting `cap`; overflow beyond days*cap spills onto extra capped days.
 * 15/3 -> [5,5,5]; 14/3 -> [5,5,4]; 20/3 cap 4 -> [4,4,4,4,4].
 */
export function spreadAcrossDays(total: number, days: number, cap: number): number[] {
  if (total <= 0 || days <= 0) return [];
  const safeCap = Math.max(1, cap);
  const out: number[] = [];
  let left = total;
  let daysLeft = days;
  while (left > 0) {
    const target = daysLeft > 0 ? Math.ceil(left / daysLeft) : safeCap;
    const perDay = Math.min(safeCap, target, left);
    out.push(perDay);
    left -= perDay;
    daysLeft--;
    if (out.length > 365) break; // paranoia stop
  }
  return out;
}

/**
 * Lectures expected by the END of `weekNo` for the weekly modes.
 * weekly3 -> 3 x week; weekly1 -> 1 x week. Accordion and manual follow the
 * LMS (what has opened) or the student, so there is no formula — null.
 */
export function expectedByWeek(mode: CourseMode, weekNo: number, weeklyTarget?: number | null): number | null {
  if (weekNo < 1) return 0;
  if (mode === 'weekly3') return (weeklyTarget ?? 3) * weekNo;
  if (mode === 'weekly1') return (weeklyTarget ?? 1) * weekNo;
  return null;
}

/** Lectures still to do from released ones (never negative). */
export function remainingLectures(lecturesDone: number, lecturesReleased: number): number {
  return Math.max(0, lecturesReleased - lecturesDone);
}
