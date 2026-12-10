/**
 * Semester projection (plan §6): lectures remaining / planned per week gives
 * the weeks needed; compare with the weeks left and say it in plain words.
 * "Approximate" when the total is unknown (the LMS only reveals what has
 * opened) — the student's total or the mode default is used, and the message
 * says so. Projections only count RELEASED lectures: the caller feeds
 * remaining = released - done, so the plan never finishes lectures that do
 * not exist yet.
 */
import { addDays, daysBetween, formatLmsDate, startOfWeek } from '../dates';

export interface ProjectionInput {
  /** Known total lectures; omit to fall back to `fallbackTotal` (approximate). */
  lecturesTotal?: number;
  /** Used when lecturesTotal is unknown (mode default or student value). */
  fallbackTotal: number;
  lecturesDone: number;
  /** Lectures already released by the LMS (caps the remaining count). */
  lecturesReleased?: number;
  lecturesPerWeek: number;
  now: Date;
  semesterStart: Date;
  /** Defaults to semesterStart + 18 weeks (plan §6). */
  semesterEnd?: Date;
}

export interface Projection {
  status: 'done' | 'on_track' | 'behind';
  approximate: boolean;
  finishDate: Date;
  weeksNeeded: number;
  weeksLeft: number;
  /** Behind only: the weekly pace that would still finish in time. */
  neededPerWeek?: number;
  /** On track only: whole weeks between finish and semester end. */
  weeksEarly?: number;
  message: string;
}

export const DEFAULT_SEMESTER_WEEKS = 18;

export function defaultSemesterEnd(semesterStart: Date): Date {
  return addDays(startOfWeek(semesterStart), DEFAULT_SEMESTER_WEEKS * 7 - 1);
}

export function projectSemester(input: ProjectionInput): Projection {
  const approximate = input.lecturesTotal === undefined || input.lecturesTotal === null;
  const total = approximate
    ? Math.max(input.fallbackTotal, input.lecturesDone)
    : input.lecturesTotal!;
  const released = input.lecturesReleased ?? total;
  const remaining = Math.max(0, Math.min(total, released) - input.lecturesDone);

  const end = input.semesterEnd ?? defaultSemesterEnd(input.semesterStart);
  const perWeek = Math.max(1, input.lecturesPerWeek);
  const weeksNeeded = Math.ceil(remaining / perWeek);
  // Finish at the end of the week `weeksNeeded` weeks from now.
  const finishDate = addDays(startOfWeek(input.now), weeksNeeded * 7 - 1);
  const weeksLeft = Math.max(0, Math.floor(daysBetween(input.now, end) / 7));

  const prefix = approximate ? 'Approximate (the LMS has not revealed every lecture): ' : '';

  if (remaining === 0) {
    return {
      status: 'done',
      approximate,
      finishDate,
      weeksNeeded: 0,
      weeksLeft,
      message: `${prefix}All released lectures are done.`,
    };
  }

  if (finishDate.getTime() <= end.getTime()) {
    const weeksEarly = Math.max(0, Math.floor(daysBetween(finishDate, end) / 7));
    const earlyPart =
      weeksEarly > 0 ? `, ${weeksEarly} week${weeksEarly === 1 ? '' : 's'} before the semester ends` : '';
    return {
      status: 'on_track',
      approximate,
      finishDate,
      weeksNeeded,
      weeksLeft,
      weeksEarly,
      message: `${prefix}On track: you finish around ${formatLmsDate(finishDate)}${earlyPart}.`,
    };
  }

  const neededPerWeek = Math.max(perWeek, Math.ceil(remaining / Math.max(1, weeksLeft)));
  const weeksLate = Math.ceil(daysBetween(end, finishDate) / 7);
  return {
    status: 'behind',
    approximate,
    finishDate,
    weeksNeeded,
    weeksLeft,
    neededPerWeek,
    message:
      `${prefix}Behind: at ${perWeek} lecture${perWeek === 1 ? '' : 's'} a week you finish ` +
      `${weeksLate} week${weeksLate === 1 ? '' : 's'} after the semester ends; you need ` +
      `${neededPerWeek} lectures a week to finish in time.`,
  };
}
