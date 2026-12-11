import { describe, expect, it } from 'vitest';

import {
  ANNOUNCEMENT_METHOD_PATH,
  ALLOWLIST_PATTERNS,
  checkPostbackControl,
  isAnnouncementMethodPath,
} from './allowlist';

describe('postback allowlist', () => {
  it('allows the read-only Home navigation controls for every row index', () => {
    const rows = [0, 2, 7, 11];
    for (const i of rows) {
      expect(checkPostbackControl(`ctl00$MainContent$gvCourseList$ctl0${i}$ibtnQuizzes`)).toEqual({
        allowed: true,
        kind: 'quizzes',
      });
      expect(
        checkPostbackControl(`ctl00$MainContent$gvCourseList$ctl0${i}$ibtnAssignments`),
      ).toMatchObject({ allowed: true, kind: 'assignments' });
      expect(checkPostbackControl(`ctl00$MainContent$gvCourseList$ctl0${i}$ibtnGDB`)).toMatchObject({
        allowed: true,
        kind: 'gdb',
      });
      expect(
        checkPostbackControl(`ctl00$MainContent$gvCourseList$ctl0${i}$ibtnnnouncements_11`),
      ).toMatchObject({ allowed: true, kind: 'announcements' });
      expect(
        checkPostbackControl(`ctl00$MainContent$gvCourseList$ctl0${i}$imgActivitySession`),
      ).toMatchObject({ allowed: true, kind: 'activitySession' });
      expect(
        checkPostbackControl(`ctl00$MainContent$gvCourseList$ctl0${i}$ibtnCourseHome`),
      ).toMatchObject({ allowed: true, kind: 'courseHome' });
      expect(
        checkPostbackControl(`ctl00$MainContent$gvCourseList$ctl0${i}$lbtnCurrentLesson`),
      ).toMatchObject({ allowed: true, kind: 'currentLesson' });
    }
  });

  it('rejects controls that submit, upload or otherwise write', () => {
    const denied = [
      'ctl00$MainContent$gvTileRepeaterAssignment$ctl00$imgBtnSubmit',
      'ctl00$MainContent$gvTileRepeaterAssignment$ctl00$lbtnUploadSolution',
      'ctl00$MainContent$gvTileRepeaterGDB$ctl00$lbtnReply',
      'ctl00$MainContent$btnSaveDraft',
      'ctl00$MainContent$btnConfirmQuiz',
      'ibtnLogin',
      'ctl00$MainContent$gvCourseList$ctl00$btnAttemptQuiz',
    ];
    for (const name of denied) {
      const check = checkPostbackControl(name);
      expect(check.allowed, name).toBe(false);
    }
  });

  it('rejects anything not on the allowlist even without a deny word', () => {
    expect(checkPostbackControl('ctl00$MainContent$gvTileRepeaterQuiz$ctl00$lbtnViewQuiz').allowed).toBe(false);
    expect(checkPostbackControl('ctl00$MainContent$lbtnGradeBook').allowed).toBe(false);
    expect(checkPostbackControl('ctl00$MainContent$gvCourseList$ctl00$ibtnSomethingElse').allowed).toBe(false);
    expect(checkPostbackControl('').allowed).toBe(false);
    expect(checkPostbackControl('   ').allowed).toBe(false);
  });

  it('exposes every allowlist regex through ALLOWLIST_PATTERNS', () => {
    expect(ALLOWLIST_PATTERNS).toHaveLength(7);
    expect(
      ALLOWLIST_PATTERNS.some((re) => re.test('ctl00$MainContent$gvCourseList$ctl03$ibtnQuizzes')),
    ).toBe(true);
  });

  it('only accepts the exact announcement page-method path', () => {
    expect(isAnnouncementMethodPath(ANNOUNCEMENT_METHOD_PATH)).toBe(true);
    expect(isAnnouncementMethodPath('/Announcements/AnnouncementsList.aspx')).toBe(false);
    expect(
      isAnnouncementMethodPath('/Announcements/AnnouncementsList.aspx/UpdateAnnouncementWebMethod'),
    ).toBe(false);
    expect(isAnnouncementMethodPath(ANNOUNCEMENT_METHOD_PATH.toLowerCase())).toBe(false);
  });
});
