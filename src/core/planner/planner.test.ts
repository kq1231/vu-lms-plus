import { describe, expect, it } from 'vitest';

import { formatIsoLocal, startOfWeek } from '../dates';
import type { Course } from '../schemas';
import { allocateCatchUp } from './catchup';
import { proposePacing } from './detect';
import { applyDetectedPacing, resetPacingToDetected, savePacingOverride } from './overrides';
import { expectedByWeek, resolvePacing, spreadAcrossDays } from './pacing';
import { projectSemester } from './projection';

describe('pacing basics (plan-required tests)', () => {
  it('a standard (weekly3) course gives 3 lectures a week', () => {
    const pacing = resolvePacing({ mode: 'weekly3' });
    expect(pacing.weeklyTarget).toBe(3);
    expect(pacing.studyDays).toEqual([1, 3, 5]); // Mon/Wed/Fri default
    expect(expectedByWeek('weekly3', 1)).toBe(3);
    expect(expectedByWeek('weekly3', 9)).toBe(27);
    // Labs give 1 a week.
    expect(expectedByWeek('weekly1', 9)).toBe(9);
    // Accordion/manual follow the LMS/student: no formula.
    expect(expectedByWeek('accordion', 9)).toBeNull();
    expect(expectedByWeek('manual', 9)).toBeNull();
  });

  it('15 videos on 3 study days give 5 a day', () => {
    expect(spreadAcrossDays(15, 3, 5)).toEqual([5, 5, 5]);
  });

  it('14 videos give 5, 5, 4', () => {
    expect(spreadAcrossDays(14, 3, 5)).toEqual([5, 5, 4]);
  });

  it('a lower daily cap spills onto extra capped days, never over cap', () => {
    expect(spreadAcrossDays(20, 3, 4)).toEqual([4, 4, 4, 4, 4]);
    expect(spreadAcrossDays(7, 3, 2)).toEqual([2, 2, 2, 1]);
    expect(spreadAcrossDays(0, 3, 5)).toEqual([]);
  });
});

describe('catch-up allocation (plan §4.3)', () => {
  // Mon 2026-12-07.
  const monday = new Date(2026, 11, 7);
  const iso = (offset: number) => {
    const d = startOfWeek(monday);
    d.setDate(d.getDate() + offset);
    return formatIsoLocal(d);
  };

  it('spreads the backlog at most 1 lecture per subject per day on study days', () => {
    const plan = allocateCatchUp({
      from: monday,
      horizonDays: 7,
      backlog: { CS101: 3, MTH202: 1 },
      studyDays: { CS101: [1, 3, 5], MTH202: [1, 3, 5] },
    });
    // Mon, Wed, Fri -> CS101 gets 1 on each; MTH202 gets its 1 on Monday only.
    expect(plan.allocations[iso(0)]).toEqual({ CS101: 1, MTH202: 1 });
    expect(plan.allocations[iso(2)]).toEqual({ CS101: 1 });
    expect(plan.allocations[iso(4)]).toEqual({ CS101: 1 });
    expect(plan.remaining).toEqual({ CS101: 0, MTH202: 0 });
    // Tue/Thu/Sat/Sun carry nothing.
    expect(plan.allocations[iso(1)]).toBeUndefined();
  });

  it('a day already viewed keeps its frozen allocation and consumes backlog', () => {
    const frozenMon = { CS101: 1 };
    const plan = allocateCatchUp({
      from: monday,
      horizonDays: 7,
      backlog: { CS101: 3 },
      studyDays: { CS101: [1, 3, 5] },
      frozen: { [iso(0)]: frozenMon },
    });
    expect(plan.frozenDates).toEqual([iso(0)]);
    expect(plan.allocations[iso(0)]).toEqual({ CS101: 1 }); // verbatim
    // Backlog was 3, Monday's frozen 1 consumed it -> 2 left on Wed/Fri.
    expect(plan.remaining).toEqual({ CS101: 0 });
    expect(plan.allocations[iso(2)]).toEqual({ CS101: 1 });
  });

  it('frozen allocations survive even when they would not be planned again', () => {
    // Frozen 2 on a non-study day must be kept exactly (already shown to the user).
    const plan = allocateCatchUp({
      from: monday,
      horizonDays: 3,
      backlog: { CS101: 2 },
      studyDays: { CS101: [3] }, // only Wednesday
      frozen: { [iso(0)]: { CS101: 2 } }, // Monday, frozen earlier
    });
    expect(plan.allocations[iso(0)]).toEqual({ CS101: 2 });
    expect(plan.remaining).toEqual({ CS101: 0 });
    expect(plan.allocations[iso(2)]).toBeUndefined(); // nothing left to plan
  });
});

describe('detection proposal (plan §6: only a proposal, with a reason)', () => {
  it('proposes short-video for accordion layouts with a concrete reason', () => {
    const p = proposePacing({ layout: 'accordion', weeklyGroups: 14, lessonsTotal: 187 });
    expect(p).toEqual({ mode: 'accordion', reason: 'found 14 weekly groups, 187 videos' });
  });

  it('proposes short-video for flat pages with far more lessons than standard', () => {
    expect(proposePacing({ layout: 'index', weeklyGroups: 1, lessonsTotal: 96 })?.mode).toBe('accordion');
  });

  it('keeps standard courses as weekly3 (no proposal)', () => {
    expect(proposePacing({ layout: 'index', weeklyGroups: 1, lessonsTotal: 51 })).toBeNull();
  });
});

describe('student overrides survive re-sync (plan-required test)', () => {
  const nowIso = '2026-12-10T09:00:00.000Z';

  it('an edited course keeps its mode/weeklyTarget when LMS numbers change, with a notice', () => {
    const edited = savePacingOverride(
      undefined,
      { code: 'CS101', name: 'Introduction to Computing', mode: 'weekly3', weeklyTarget: 4, studyDays: [2, 4] },
      { lessonsTotal: 234, weeklyGroups: 16 },
      nowIso,
    );
    expect(edited.pacingSource).toBe('edited');
    expect(edited.pacingBase?.lessonsTotal).toBe(234);

    // Re-sync: LMS opened a new week (17 groups now).
    const { course, notices } = applyDetectedPacing(
      edited,
      {
        code: 'CS101',
        proposal: { mode: 'accordion', reason: 'found 17 weekly groups, 250 videos' },
        numbers: { layout: 'accordion', weeklyGroups: 17, lessonsTotal: 250, lecturesOpened: 100 },
      },
      nowIso,
    );
    // The override survives — the detection must NOT switch the mode back.
    expect(course.mode).toBe('weekly3');
    expect(course.weeklyTarget).toBe(4);
    expect(course.studyDays).toEqual([2, 4]);
    expect(course.pacingSource).toBe('edited');
    // Facts still refresh.
    expect(course.lecturesTotal).toBe(250);
    expect(course.lecturesOpened).toBe(100);
    // ...and the drift is reported.
    expect(notices).toHaveLength(2);
    expect(notices[0]!.message).toContain('250 lessons (was 234');
    expect(notices[1]!.message).toContain('17 weekly groups (was 16');
  });

  it('a detected course adopts the proposal and carries no override marker', () => {
    const { course, notices } = applyDetectedPacing(
      undefined,
      {
        code: 'CS101',
        name: 'Introduction to Computing',
        proposal: { mode: 'accordion', reason: 'found 16 weekly groups, 234 videos' },
        numbers: { layout: 'accordion', weeklyGroups: 16, lessonsTotal: 234, lecturesWatched: 43 },
      },
      nowIso,
    );
    expect(notices).toHaveLength(0);
    expect(course.mode).toBe('accordion');
    expect(course.detectedMode).toBe('accordion');
    expect(course.pacingSource).toBe('detected');
    expect(course.lecturesDone).toBe(43);
    expect(course.pacingBase).toBeUndefined();
  });

  it('resetPacingToDetected drops the override and returns to the detected mode', () => {
    const edited = savePacingOverride(
      { code: 'CS101', name: 'X', detectedMode: 'accordion', lecturesTotal: 234 } as Course,
      { code: 'CS101', name: 'X', mode: 'manual' },
      { lessonsTotal: 234, weeklyGroups: 16 },
      nowIso,
    );
    expect(edited.mode).toBe('manual');
    const reset = resetPacingToDetected(edited);
    expect(reset.mode).toBe('accordion');
    expect(reset.pacingSource).toBe('detected');
    expect(reset.pacingBase).toBeUndefined();
  });
});

describe('semester projection (plan-required: on track and behind scenarios)', () => {
  // Semester: Mon 12 Oct 2026, ends ~18 weeks later by default.
  const semesterStart = new Date(2026, 9, 12);
  const now = new Date(2026, 11, 9); // Wed 9 Dec, ~week 9
  const end = new Date(2027, 1, 15); // 15 Feb 2027

  it('on track: 30 of 45 done at 3/week finishes before the semester ends', () => {
    const p = projectSemester({
      lecturesTotal: 45,
      fallbackTotal: 45,
      lecturesDone: 30,
      lecturesPerWeek: 3,
      now,
      semesterStart,
      semesterEnd: end,
    });
    expect(p.status).toBe('on_track');
    expect(p.weeksNeeded).toBe(5); // 15 remaining / 3
    expect(p.weeksEarly).toBeGreaterThan(0);
    expect(p.message).toContain('On track: you finish around');
    expect(p.message).toContain('before the semester ends');
  });

  it('behind: reports the pace needed to catch up', () => {
    const p = projectSemester({
      lecturesTotal: 45,
      fallbackTotal: 45,
      lecturesDone: 5,
      lecturesPerWeek: 3,
      now,
      semesterStart,
      semesterEnd: end,
    });
    expect(p.status).toBe('behind');
    expect(p.weeksNeeded).toBe(Math.ceil(40 / 3)); // 14
    expect(p.neededPerWeek).toBe(Math.ceil(40 / p.weeksLeft));
    expect(p.neededPerWeek).toBeGreaterThan(3);
    expect(p.message).toContain('Behind:');
    expect(p.message).toContain(`you need ${p.neededPerWeek} lectures a week to finish in time`);
  });

  it('approximate when the total is unknown (uses the mode default)', () => {
    const p = projectSemester({
      fallbackTotal: 45,
      lecturesDone: 30,
      lecturesPerWeek: 3,
      now,
      semesterStart,
      semesterEnd: end,
    });
    expect(p.approximate).toBe(true);
    expect(p.status).toBe('on_track');
    expect(p.message).toContain('Approximate');
  });

  it('never plans past the released lectures (remaining is capped by released)', () => {
    const p = projectSemester({
      lecturesTotal: 45,
      fallbackTotal: 45,
      lecturesDone: 10,
      lecturesReleased: 44, // one not released yet
      lecturesPerWeek: 3,
      now,
      semesterStart,
      semesterEnd: end,
    });
    expect(p.weeksNeeded).toBe(Math.ceil(34 / 3)); // plans released only
  });

  it('all done reports done', () => {
    const p = projectSemester({
      lecturesTotal: 45,
      fallbackTotal: 45,
      lecturesDone: 45,
      lecturesPerWeek: 3,
      now,
      semesterStart,
    });
    expect(p.status).toBe('done');
  });
});
