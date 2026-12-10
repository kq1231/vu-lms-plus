import { describe, expect, it } from 'vitest';

import { detectPage, pageClassOf } from './detect';

/** Minimal Document stub whose querySelector honours a whitelist. */
function fakeDoc(present: string[]): { querySelector(sel: string): Element | null } {
  return {
    querySelector: (sel: string) => (present.includes(sel) ? ({} as Element) : null),
  };
}

describe('detectPage (pathname only, no DOM yet)', () => {
  it('detects the login page', () => {
    expect(detectPage('/LMS_LP.aspx')).toBe('login');
    expect(detectPage('/')).toBe('login');
    expect(detectPage('/lms_lp.aspx')).toBe('login');
  });

  it('detects Home with and without its query parameter', () => {
    expect(detectPage('/Home.aspx')).toBe('home');
    expect(detectPage('/Home.aspx?id=abc')).toBe('home');
  });

  it('detects the read-only list pages', () => {
    expect(detectPage('/Quiz/QuizList.aspx')).toBe('quiz-list');
    expect(detectPage('/Assignments/StudentAssignmentListView.aspx')).toBe('assignment-list');
    expect(detectPage('/GDB/Default.aspx')).toBe('gdb-list');
    expect(detectPage('/Announcements/AnnouncementsList.aspx')).toBe('announcements');
  });

  it('detects course home', () => {
    expect(detectPage('/CourseHome.aspx')).toBe('course-home');
  });

  it('returns other for unknown and submission-style pages', () => {
    expect(detectPage('/GradeBook/GradeBook.aspx')).toBe('other');
    expect(detectPage('/Assignments/InstructorComments.aspx')).toBe('other');
    expect(detectPage('/Quiz/TakeQuiz.aspx')).toBe('other');
    expect(detectPage('/')).not.toBe('other');
  });
});

describe('detectPage (DOM marker verification)', () => {
  it('keeps a page kind when its markers are present', () => {
    const doc = fakeDoc(['#txtStudentID', '#ibtnLogin']);
    expect(detectPage('/LMS_LP.aspx', doc)).toBe('login');
  });

  it('downgrades to other when the markers are missing (fail safe)', () => {
    const doc = fakeDoc([]);
    expect(detectPage('/LMS_LP.aspx', doc)).toBe('other');
    expect(detectPage('/Home.aspx', doc)).toBe('other');
    expect(detectPage('/Quiz/QuizList.aspx', doc)).toBe('other');
    expect(detectPage('/Announcements/AnnouncementsList.aspx', doc)).toBe('other');
  });

  it('accepts any of the alternative markers', () => {
    expect(detectPage('/Announcements/AnnouncementsList.aspx', fakeDoc(['.accordion-header']))).toBe(
      'announcements',
    );
    expect(detectPage('/CourseHome.aspx', fakeDoc(['#MainContent_divIndex']))).toBe('course-home');
    // The stub matches selector strings, so pass the real prefix selector the
    // detector uses (matches e.g. #m_accordion_2 in a real document).
    expect(detectPage('/CourseHome.aspx', fakeDoc(['[id^="m_accordion"]']))).toBe('course-home');
  });
});

describe('pageClassOf', () => {
  it('maps kinds to html classes and null for other', () => {
    expect(pageClassOf('login')).toBe('vlp-login');
    expect(pageClassOf('home')).toBe('vlp-home');
    expect(pageClassOf('course-home')).toBe('vlp-course-home');
    expect(pageClassOf('other')).toBeNull();
  });
});
