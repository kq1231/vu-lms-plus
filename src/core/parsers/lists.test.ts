import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { parseHtml } from '../dom';
import { parseQuizzes } from './quizzes';
import { parseAssignments } from './assignments';
import { parseGdbs } from './gdb';
import { parseSubmissionText } from './tileCommon';

const load = (fixture: string) =>
  parseHtml(readFileSync(`fixtures/sanitized/${fixture}`, 'utf8'));

describe('parseQuizzes (fixture 26, CS101, 6 quiz tiles)', () => {
  const result = parseQuizzes(load('26-initial.html'));

  it('parses all six tiles with dates, marks, status and result', () => {
    expect(result.outcome).toBe('ok');
    if (result.outcome !== 'ok') return;
    expect(result.data.courseCode).toBe('CS101');
    expect(result.data.items).toHaveLength(6);
    const q1 = result.data.items[0]!;
    expect(q1.title).toBe('Semester Quiz # 1');
    expect(q1.normalizedTitle).toBe('semester quiz 1');
    expect(q1.type).toBe('quiz');
    // Quiz dates carry times of day and must be preserved.
    expect(q1.startDate).toBe('2026-11-26T00:00:00');
    expect(q1.dueDate).toBe('2026-11-27T23:59:00');
    expect(q1.marks).toBe(10);
    expect(q1.result).toBe(1);
    expect(q1.status).toBe('submitted');
  });

  it('maps LMS states: Closed+not submitted -> closed, "-" -> todo', () => {
    if (result.outcome !== 'ok') return;
    // Quiz 3: status Closed, submit status "Result Declared" -> submitted (graded).
    expect(result.data.items[2]!.status).toBe('submitted');
    expect(result.data.items[2]!.result).toBe(0);
    // Quiz 4: status "-", no submission -> still todo (future).
    expect(result.data.items[3]!.status).toBe('todo');
    expect(result.data.items[3]!.result).toBeUndefined();
  });
});

describe('parseAssignments (fixtures 29 CS201, 33 CS201P)', () => {
  const result = parseAssignments(load('29-initial.html'));

  it('reads titles from Label3 and end-of-day due dates', () => {
    expect(result.outcome).toBe('ok');
    if (result.outcome !== 'ok') return;
    expect(result.data.courseCode).toBe('CS201');
    expect(result.data.items).toHaveLength(2);
    const a1 = result.data.items[0]!;
    expect(a1.title).toBe('Assignment No. 1');
    expect(a1.type).toBe('assignment');
    // "Nov 26, 2026" has no time of day -> stored as local end of day.
    expect(a1.dueDate).toBe('2026-11-26T23:59:59');
    expect(a1.marks).toBe(20);
    expect(a1.result).toBe(20);
    expect(a1.status).toBe('submitted');
  });

  it('marks an open assignment with a submit button as todo (fixture 29 tile 1)', () => {
    if (result.outcome !== 'ok') return;
    const a2 = result.data.items[1]!;
    expect(a2.title).toBe('Assignment No 2 - CISCO C++ Programming Essentials');
    expect(a2.status).toBe('todo');
    expect(a2.result).toBeUndefined();
    expect(a2.dueDate).toBe('2026-12-28T23:59:59');
  });

  it('parses the CS201P page (fixture 33) including closed tiles', () => {
    const cs201p = parseAssignments(load('33-initial.html'));
    expect(cs201p.outcome).toBe('ok');
    if (cs201p.outcome !== 'ok') return;
    expect(cs201p.data.courseCode).toBe('CS201P');
    expect(cs201p.data.items).toHaveLength(1);
    // Submitted with a submit date parsed from "Nov 06,2026 05:03 PM".
    expect(cs201p.data.items[0]!.status).toBe('submitted');
  });
});

describe('parseGdbs (fixture 24, one GDB tile)', () => {
  const result = parseGdbs(load('24-initial.html'));

  it('reads the GDB tile layout (marks in Label9, dates in Label4/Label3)', () => {
    expect(result.outcome).toBe('ok');
    if (result.outcome !== 'ok') return;
    expect(result.data.courseCode).toBe('CS101');
    expect(result.data.items).toHaveLength(1);
    const gdb = result.data.items[0]!;
    expect(gdb.title).toBe('Graded Discussion Board');
    expect(gdb.type).toBe('gdb');
    expect(gdb.marks).toBe(5);
    expect(gdb.startDate).toBe('2026-11-16T23:59:59');
    expect(gdb.dueDate).toBe('2026-11-27T23:59:59');
    // Submitted ("SubmittedSubmit Date: Nov 18,2026 07:20 PM") beats Closed.
    expect(gdb.status).toBe('submitted');
    expect(gdb.postbackName).toBe('ctl00$MainContent$gvTileRepeaterGDB$ctl00$lbtnView');
  });
});

describe('empty lists (fixtures 46 ECO401/47 ENG101 assignments, 48 VU001 quizzes)', () => {
  it('a course with no assignments parses as empty, not unrecognised', () => {
    for (const fixture of [
      '46-Assignments-StudentAssignmentListView.aspx-ECO401---Economics-empty.html',
      '47-Assignments-StudentAssignmentListView.aspx-ENG101---English-Comprehension-empty.html',
    ]) {
      const result = parseAssignments(load(fixture));
      expect(result.outcome).toBe('empty');
    }
  });

  it('a course with no quizzes parses as empty, not unrecognised', () => {
    const result = parseQuizzes(load('48-Quiz-QuizList.aspx-VU001---Introduction-to-e-Learning-empty.html'));
    expect(result.outcome).toBe('empty');
  });

  it('the frame alone means empty; tiles win when both are present', () => {
    const frame = parseHtml('<html><body><div id="MainContent_divRecord"></div></body></html>');
    for (const parse of [parseQuizzes, parseAssignments, parseGdbs]) {
      expect(parse(frame).outcome).toBe('empty');
    }
    const both = parseHtml(
      '<html><body><h3 class="m-subheader__title">CS101 - X</h3><div id="MainContent_divRecord"></div><div id="MainContent_gvTileRepeaterQuiz_pnl_0">' +
        '<span id="MainContent_gvTileRepeaterQuiz_lblTitle_0">Quiz 1</span>' +
        '<span id="MainContent_gvTileRepeaterQuiz_lblStartDate_0">Dec 01, 2026 10:00 AM</span>' +
        '<span id="MainContent_gvTileRepeaterQuiz_lblEndDate_0">Dec 02, 2026 11:00 PM</span></body></html>',
    );
    expect(parseQuizzes(both).outcome).toBe('ok');
  });
});

describe('non-ok outcomes for list parsers', () => {
  it('login page -> login-required for every list parser', () => {
    const doc = load('01-initial.html');
    expect(parseQuizzes(doc).outcome).toBe('login-required');
    expect(parseAssignments(doc).outcome).toBe('login-required');
    expect(parseGdbs(doc).outcome).toBe('login-required');
  });

  it('wrong page -> unrecognised with a reason', () => {
    const doc = load('05-initial.html');
    expect(parseQuizzes(doc).outcome).toBe('unrecognised');
    expect(parseAssignments(doc).outcome).toBe('unrecognised');
    expect(parseGdbs(doc).outcome).toBe('unrecognised');
  });

  it('garbage input never throws', () => {
    const empty = parseHtml('<html><body></body></html>');
    expect(parseQuizzes(empty).outcome).toBe('unrecognised');
    expect(parseAssignments(empty).outcome).toBe('unrecognised');
    expect(parseGdbs(empty).outcome).toBe('unrecognised');
  });
});

describe('parseSubmissionText', () => {
  it('parses "SubmittedSubmit Date: Nov 05,2026 01:50 PM" (no space after comma)', () => {
    const s = parseSubmissionText('SubmittedSubmit Date: Nov 05,2026 01:50 PM');
    expect(s.submitted).toBe(true);
    expect(s.submitDate).toBe('2026-11-05T13:50:00');
    expect(s.resultDeclared).toBe(false);
  });

  it('parses "Result Declared" as submitted+graded and "-" as not submitted', () => {
    expect(parseSubmissionText('Result Declared').submitted).toBe(true);
    expect(parseSubmissionText('Result Declared').resultDeclared).toBe(true);
    const s = parseSubmissionText('-');
    expect(s.submitted).toBe(false);
    expect(s.submitDate).toBeUndefined();
  });
});
