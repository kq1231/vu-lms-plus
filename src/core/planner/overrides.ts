/**
 * Student pacing overrides (plan §6): a student's edits are stored on the
 * Course (pacingSource 'edited' + pacingBase) and sync NEVER overwrites them.
 * When the LMS numbers change under an override, the merge emits a notice so
 * the UI can ask the student to accept or ignore the change. Each edited
 * course is identifiable (pacingSource) and can be reset to the detected
 * mode by dropping the override fields.
 */
import { CourseSchema, type Course } from '../schemas';
import type { DetectedNumbers, PacingProposal } from './detect';

export interface PacingNotice {
  courseCode: string;
  message: string;
}

export interface DetectedPacingFacts {
  code: string;
  name?: string;
  /** Detection proposal from the course-home layout/counts. */
  proposal: PacingProposal | null;
  /** Raw numbers seen this sync (facts, refreshed even under overrides). */
  numbers: Partial<DetectedNumbers> & { lecturesOpened?: number; lecturesWatched?: number };
}

/** Merge one sync's detected pacing facts into the stored course. */
export function applyDetectedPacing(
  existing: Course | undefined,
  facts: DetectedPacingFacts,
  nowIso: string,
): { course: Course; notices: PacingNotice[] } {
  const notices: PacingNotice[] = [];

  // The student edited pacing: keep every choice, refresh facts only.
  if (existing && existing.pacingSource === 'edited') {
    const course: Course = {
      ...existing,
      lecturesTotal: facts.numbers.lessonsTotal ?? existing.lecturesTotal,
      lecturesOpened: facts.numbers.lecturesOpened ?? existing.lecturesOpened,
      mode: existing.mode, // never overwritten
    };
    const base = existing.pacingBase;
    if (base) {
      if (
        base.lessonsTotal !== undefined &&
        facts.numbers.lessonsTotal !== undefined &&
        facts.numbers.lessonsTotal !== base.lessonsTotal
      ) {
        notices.push({
          courseCode: existing.code,
          message: `LMS now shows ${facts.numbers.lessonsTotal} lessons (was ${base.lessonsTotal} when you edited pacing). Review your pacing settings.`,
        });
      }
      if (
        base.weeklyGroups !== undefined &&
        facts.numbers.weeklyGroups !== undefined &&
        facts.numbers.weeklyGroups !== base.weeklyGroups
      ) {
        notices.push({
          courseCode: existing.code,
          message: `LMS now shows ${facts.numbers.weeklyGroups} weekly groups (was ${base.weeklyGroups}). A new week may have opened — review your pacing settings.`,
        });
      }
    }
    return { course: CourseSchema.parse(course), notices };
  }

  // Detected (or brand-new) course: adopt the proposal, or keep a previous
  // detected mode when this page had nothing to say.
  const mode = facts.proposal?.mode ?? existing?.detectedMode ?? existing?.mode ?? 'weekly3';
  const course: Course = CourseSchema.parse({
    ...(existing ?? {}),
    code: facts.code,
    name: facts.name ?? existing?.name ?? facts.code,
    colorHex: existing?.colorHex ?? '#71717a',
    mode,
    detectedMode: facts.proposal?.mode ?? existing?.detectedMode ?? mode,
    lecturesTotal: facts.numbers.lessonsTotal ?? existing?.lecturesTotal,
    lecturesOpened: facts.numbers.lecturesOpened ?? existing?.lecturesOpened,
    lecturesDone: facts.numbers.lecturesWatched ?? existing?.lecturesDone,
    pacingSource: 'detected',
    // No pacingBase: nothing was hand-edited, so nothing to compare against.
    pacingBase: undefined,
  });
  return { course, notices };
}

/** The editor's "save" for one course: record what the student confirmed. */
export function savePacingOverride(
  existing: Course | undefined,
  edited: Pick<Course, 'code' | 'name'> &
    Partial<Pick<Course, 'colorHex' | 'mode' | 'studyDays' | 'dailyCap' | 'weeklyTarget' | 'lecturesTotal'>>,
  observedNumbers: { lessonsTotal?: number; weeklyGroups?: number; lecturesOpened?: number },
  nowIso: string,
): Course {
  const course: Course = CourseSchema.parse({
    ...(existing ?? {}),
    code: edited.code,
    name: edited.name,
    colorHex: edited.colorHex ?? existing?.colorHex ?? '#71717a',
    mode: edited.mode ?? existing?.mode ?? 'weekly3',
    studyDays: edited.studyDays ?? existing?.studyDays,
    dailyCap: edited.dailyCap ?? existing?.dailyCap,
    weeklyTarget: edited.weeklyTarget ?? existing?.weeklyTarget,
    lecturesTotal: edited.lecturesTotal ?? existing?.lecturesTotal,
    lecturesOpened: observedNumbers.lecturesOpened ?? existing?.lecturesOpened,
    lecturesDone: existing?.lecturesDone,
    pacingSource: 'edited',
    detectedMode: existing?.detectedMode,
    pacingBase: {
      lessonsTotal: observedNumbers.lessonsTotal,
      weeklyGroups: observedNumbers.weeklyGroups,
      lecturesOpened: observedNumbers.lecturesOpened,
      recordedAt: nowIso,
    },
  });
  return course;
}

/** Back to the detection: drop the override marker and base. */
export function resetPacingToDetected(course: Course): Course {
  return CourseSchema.parse({
    ...course,
    mode: course.detectedMode ?? course.mode,
    pacingSource: 'detected',
    pacingBase: undefined,
  });
}
