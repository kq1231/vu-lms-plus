import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { parseHtml } from '../dom';
import { parseCourseHome, courseHomeTotals, parseDurationSec } from './courseHome';

const load = (fixture: string) =>
  parseHtml(readFileSync(`fixtures/sanitized/${fixture}`, 'utf8'));

describe('parseCourseHome — accordion layout (fixture 38, CS101 short videos)', () => {
  const result = parseCourseHome(load('38-initial.html'));

  it('detects the accordion layout with 16 week groups', () => {
    expect(result.outcome).toBe('ok');
    if (result.outcome !== 'ok') return;
    expect(result.data.layout).toBe('accordion');
    expect(result.data.weeks).toHaveLength(16);
    expect(result.data.weeks[0]!.label).toBe('Week 01');
    expect(result.data.weeks[8]!.label).toBe('Week 09');
  });

  it('reads lesson titles, durations, watched flags and discussion state', () => {
    if (result.outcome !== 'ok') return;
    const first = result.data.weeks[0]!.lessons[0]!;
    expect(first.title).toBe('Topic-001. Introduction to Computer Science');
    expect(first.srNo).toBe(1);
    expect(first.durationSec).toBe(18 * 60 + 53);
    expect(first.watched).toBe(true);
    expect(first.discussion).toBe('closed');
    expect(first.contentKinds).toContain('video');
    expect(first.revise).toBe(true);
    expect(first.postbackName).toBe(
      'ctl00$MainContent$lstWeeklySchedule$ctrl0$rptIndex$ctl00$lbtnViewLesson',
    );
  });

  it('totals: 234 lessons, 43 watched, ~72h of video, 9 weeks marked up to current', () => {
    if (result.outcome !== 'ok') return;
    const t = courseHomeTotals(result.data);
    expect(t.lessonsTotal).toBe(234);
    expect(t.watched).toBe(43);
    expect(t.weeklyGroups).toBe(16);
    expect(t.weeksReleased).toBe(9);
    expect(t.durationSec).toBeGreaterThan(70 * 3600);
    expect(t.durationSec).toBeLessThan(75 * 3600);
  });

  it('per-week lesson counts feed short-video pacing (week 0 has 11)', () => {
    if (result.outcome !== 'ok') return;
    expect(result.data.weeks.map((w) => w.lessons.length).slice(0, 5)).toEqual([11, 12, 15, 13, 14]);
    // Activity rows (assignment shortcuts) are captured separately.
    expect(result.data.weeks[2]!.activities.length).toBeGreaterThan(0);
  });
});

describe('parseCourseHome — index layout (fixture 41, CS201)', () => {
  const result = parseCourseHome(load('41-initial.html'));

  it('detects the flat index layout with one group of 51 lessons', () => {
    expect(result.outcome).toBe('ok');
    if (result.outcome !== 'ok') return;
    expect(result.data.layout).toBe('index');
    expect(result.data.weeks).toHaveLength(1);
    expect(result.data.weeks[0]!.label).toBeNull();
    expect(courseHomeTotals(result.data).lessonsTotal).toBe(51);
    // Durations can be "N/A" -> reported as null, never guessed.
    const unknownDuration = result.data.weeks[0]!.lessons.find((l) => l.durationSec === null);
    expect(unknownDuration).toBeDefined();
  });
});

describe('course home edge cases', () => {
  it('login page -> login-required', () => {
    expect(parseCourseHome(load('01-initial.html')).outcome).toBe('login-required');
  });

  it('unrelated page -> unrecognised', () => {
    expect(parseCourseHome(load('26-initial.html')).outcome).toBe('unrecognised');
  });

  it('parseDurationSec handles LMS formats and refuses junk', () => {
    expect(parseDurationSec('00:18:53')).toBe(1133);
    expect(parseDurationSec('01:00:00')).toBe(3600);
    expect(parseDurationSec('N/A')).toBeNull();
    expect(parseDurationSec('')).toBeNull();
    expect(parseDurationSec('18:53')).toBeNull();
  });
});
