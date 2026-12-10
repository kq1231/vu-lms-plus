import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { parseHtml } from '../dom';
import { htmlToPlainText, parseAnnouncementBody, parseAnnouncementHeader, parseAnnouncements } from './announcements';

const load = (fixture: string) =>
  parseHtml(readFileSync(`fixtures/sanitized/${fixture}`, 'utf8'));

describe('parseAnnouncements list (fixture 27, before expanding)', () => {
  const result = parseAnnouncements(load('27-initial.html'));

  it('reads all 10 headers with itemIds from the onclick attributes', () => {
    expect(result.outcome).toBe('ok');
    if (result.outcome !== 'ok') return;
    expect(result.data.headers).toHaveLength(10);
    expect(result.data.courseCode).toBe('CS101');
    const first = result.data.headers[0]!;
    expect(first.itemId).toBe('237286');
    expect(first.index).toBe(0);
    expect(first.title).toContain('Extension in Quiz 3');
    // "Dec 04, 2026" has no time of day -> end-of-day ISO local.
    expect(first.postedDate).toBe('2026-12-04T23:59:59');
    expect(result.data.canLoadMore).toBe(true);
    // Nothing expanded yet: no bodies.
    expect(result.data.loadedBodies).toHaveLength(0);
  });

  it('pairs loaded bodies with their itemIds (fixture 28, one body in the DOM)', () => {
    const expanded = parseAnnouncements(
      load('28-Announcements-AnnouncementsList.aspx-CS101---Introduction-to.html'),
    );
    expect(expanded.outcome).toBe('ok');
    if (expanded.outcome !== 'ok') return;
    // Only one body made it into the captured DOM (the second expansion is in
    // api/28 but its Content div is empty in the snapshot).
    expect(expanded.data.loadedBodies).toHaveLength(1);
    const body0 = expanded.data.loadedBodies.find((b) => b.itemId === '237286');
    expect(body0?.text).toContain('Extension of Quiz 3 Submission Deadline');
    expect(body0?.text).toContain('No further extension will be provided after 05 December 2026.');
  });
});

describe('page-method body ({d: html}) -> plain text', () => {
  // Representative sanitized payload from fixtures/raw/api/027 (embedded so the
  // committed tests do not depend on the gitignored raw captures).
  const dHtml =
    '<div><p><strong>Announcement: Extension of Quiz 3 Submission Deadline</strong></p>' +
    '<p>Dear Students,</p><p>Students who have not yet attempted should avail this extended deadline.</p>' +
    '<ul><li><p>Submitted students do not need to attempt again.</p></li>' +
    '<li><p>Pending students should complete within the extended deadline.</p></li></ul>' +
    '<p>Please ensure timely completion.</p><p><strong>Regards,</strong><br>CS101 Team</p></div>';

  it('converts block elements to paragraphs and keeps a readable text', () => {
    const body = parseAnnouncementBody('237286', dHtml);
    expect(body.itemId).toBe('237286');
    expect(body.text).toBe(
      [
        'Announcement: Extension of Quiz 3 Submission Deadline',
        'Dear Students,',
        'Students who have not yet attempted should avail this extended deadline.',
        'Submitted students do not need to attempt again.',
        'Pending students should complete within the extended deadline.',
        'Please ensure timely completion.',
        'Regards,',
        'CS101 Team',
      ].join('\n'),
    );
  });

  it('never throws on junk payloads', () => {
    expect(parseAnnouncementBody('1', '').text).toBe('');
    expect(parseAnnouncementBody('1', '<div>').text).toBe('');
    expect(htmlToPlainText('plain text, no tags')).toBe('plain text, no tags');
  });
});

describe('announcement header edge cases', () => {
  it('parses a bare header element', () => {
    const doc = parseHtml(
      '<div class="accordion-header" onclick="toggleAccordion(\'999\',\'3\')">' +
        '<span>Library hours during exams</span><span>Nov 30, 2026</span></div>',
    );
    const header = parseAnnouncementHeader(doc.querySelector('div.accordion-header')!);
    expect(header).toEqual({
      itemId: '999',
      index: 3,
      title: 'Library hours during exams',
      postedDate: '2026-11-30T23:59:59',
    });
  });

  it('non-announcement pages -> unrecognised; login -> login-required', () => {
    expect(parseAnnouncements(load('05-initial.html')).outcome).toBe('unrecognised');
    expect(parseAnnouncements(load('01-initial.html')).outcome).toBe('login-required');
  });
});
