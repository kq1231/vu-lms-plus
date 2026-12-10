/**
 * Catch-up allocation (plan §4.3/§6): spread a backlog of lectures forward —
 * at most `perDayPerCourse` (default 1) lectures per subject per day, only on
 * the course's study days. A day's allocation is FROZEN once first viewed:
 * frozen days are passed in and copied verbatim; their counts are subtracted
 * from the backlog and never recomputed. Pure function.
 */
import { formatIsoLocal, startOfDay } from '../dates';

export interface CatchUpInput {
  /** First day to plan (allocation for this day may already be frozen). */
  from: Date;
  /** How many days to look ahead. */
  horizonDays: number;
  /** Remaining lectures per course code (the backlog). */
  backlog: Record<string, number>;
  /** Study days (JS weekday) per course code. */
  studyDays: Record<string, number[]>;
  /** Catch-up is gentle: 1 lecture per subject per day by default. */
  perDayPerCourse?: number;
  /**
   * Frozen allocations keyed by ISO date -> course -> lectures. Days present
   * here are kept exactly as seen and consume backlog.
   */
  frozen?: Record<string, Record<string, number>>;
}

export interface CatchUpPlan {
  /** ISO date -> course -> lectures (includes the frozen days). */
  allocations: Record<string, Record<string, number>>;
  /** Backlog that did not fit into the horizon. */
  remaining: Record<string, number>;
  /** Dates whose allocation came from `frozen` untouched. */
  frozenDates: string[];
}

export function allocateCatchUp(input: CatchUpInput): CatchUpPlan {
  const perDay = input.perDayPerCourse ?? 1;
  const allocations: Record<string, Record<string, number>> = {};
  const remaining: Record<string, number> = { ...input.backlog };
  const frozenDates: string[] = [];

  for (let i = 0; i < input.horizonDays; i++) {
    const day = startOfDay(input.from);
    day.setDate(day.getDate() + i);
    const iso = formatIsoLocal(day);
    const weekday = day.getDay();

    // 1. Frozen day: copy verbatim, consume backlog, never re-plan.
    const frozen = input.frozen?.[iso];
    if (frozen) {
      allocations[iso] = { ...frozen };
      frozenDates.push(iso);
      for (const [code, count] of Object.entries(frozen)) {
        remaining[code] = Math.max(0, (remaining[code] ?? 0) - count);
      }
      continue;
    }

    // 2. Fresh day: allocate on study days only, at most perDay per course.
    const dayPlan: Record<string, number> = {};
    for (const code of Object.keys(remaining)) {
      const studyDays = input.studyDays[code];
      if (!studyDays || !studyDays.includes(weekday)) continue;
      const left = remaining[code] ?? 0;
      if (left <= 0) continue;
      const give = Math.min(perDay, left);
      dayPlan[code] = give;
      remaining[code] = left - give;
    }
    if (Object.keys(dayPlan).length > 0) allocations[iso] = dayPlan;
  }

  return { allocations, remaining, frozenDates };
}
