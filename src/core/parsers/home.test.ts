import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { parseHtml } from '../dom';
import { parseCourseHeader, parseHome, postbackNameFromHref } from './home';
import { pageKind } from './detect';

const load = (fixture: string) =>
  parseHtml(readFileSync(`fixtures/sanitized/${fixture}`, 'utf8'));

describe('parseHome (fixture 04, 8 courses)', () => {
  const result = parseHome(load('04-Home.aspx-My-Courses-Fall-2026.html'));

  it('parses as ok with 8 course rows', () => {
    expect(result.outcome).toBe('ok');
    if (result.outcome !== 'ok') return;
    expect(result.data).toHaveLength(8);
    expect(result.data.map((c) => c.code)).toEqual([
      'CS101', 'CS201', 'CS201P', 'ECO401', 'ENG101', 'MTH202', 'MTH5101', 'VU001',
    ]);
  });

  it('extracts names, credits and instructor from the course-home anchor row', () => {
    if (result.outcome !== 'ok') return;
    const cs101 = result.data[0]!;
    expect(cs101.name).toBe('Introduction to Computing');
    expect(cs101.credits).toBe(3);
    expect(cs101.instructor).toBe('Dr. M. Tanvir Afzal');
    expect(cs101.currentLessonNo).toBe(44);
  });

  it('prefers the full name from the title over LMS-truncated text', () => {
    const doc = parseHtml(
      '<a id="MainContent_gvCourseList_ibtnCourseHome_0" title="Introduction to Programming (Practical)" href="javascript:;">CS201P - Introduction to Programming ...</a>',
    );
    expect(parseCourseHeader(doc, 0, doc.getElementById('MainContent_gvCourseList_ibtnCourseHome_0')!)).toEqual({
      code: 'CS201P',
      name: 'Introduction to Programming (Practical)',
    });
  });

  it('reports the quirky announcements postback name (ibtnnnouncements_11)', () => {
    if (result.outcome !== 'ok') return;
    expect(result.data[0]!.announcements.postbackName).toBe(
      'ctl00$MainContent$gvCourseList$ctl00$ibtnnnouncements_11',
    );
    expect(result.data[0]!.announcements.disabled).toBe(false);
  });

  it('reports disabled and missing buttons per row', () => {
    if (result.outcome !== 'ok') return;
    // Row 0: assignments button disabled; GDB usable.
    expect(result.data[0]!.assignments.disabled).toBe(true);
    expect(result.data[0]!.gdb.disabled).toBe(false);
    // Row 2 (CS201P): GDB disabled (confirmed in screen 4 summary).
    expect(result.data[2]!.gdb.disabled).toBe(true);
    // Every row has all five controls present.
    for (const course of result.data) {
      for (const key of ['quizzes', 'assignments', 'gdb', 'announcements'] as const) {
        expect(course[key].missing, `${course.code}.${key}`).toBe(false);
      }
    }
  });

  it('reports the course-home and current-lesson postbacks', () => {
    if (result.outcome !== 'ok') return;
    expect(result.data[0]!.courseHome.postbackName).toBe(
      'ctl00$MainContent$gvCourseList$ctl00$ibtnCourseHome',
    );
    expect(result.data[1]!.currentLesson?.postbackName).toBe(
      'ctl00$MainContent$gvCourseList$ctl01$lbtnCurrentLesson',
    );
  });

  it('counts new assignments from the notify badge (CS201 row shows 1)', () => {
    if (result.outcome !== 'ok') return;
    expect(result.data[1]!.newAssignmentCount).toBe(1);
    expect(result.data[0]!.newAssignmentCount).toBeUndefined();
  });
});

describe('login and unknown page detection', () => {
  it('flags the login page (fixture 01: txtStudentID/ibtnLogin)', () => {
    const doc = load('01-initial.html');
    expect(pageKind(doc)).toBe('login');
    expect(parseHome(doc).outcome).toBe('login-required');
  });

  it('reports unrecognised for a non-Home page (fixture 05 calendar)', () => {
    const doc = load('05-initial.html');
    expect(pageKind(doc)).toBe('unknown');
    const result = parseHome(doc);
    expect(result.outcome).toBe('unrecognised');
    if (result.outcome === 'unrecognised') expect(result.reason).toMatch(/gvCourseList/);
  });

  it('extracts postback names from __doPostBack hrefs', () => {
    expect(
      postbackNameFromHref("javascript:__doPostBack('ctl00$x$y','')"),
    ).toBe('ctl00$x$y');
    expect(postbackNameFromHref('/plain/link.aspx')).toBeUndefined();
    expect(postbackNameFromHref(null)).toBeUndefined();
  });
});
