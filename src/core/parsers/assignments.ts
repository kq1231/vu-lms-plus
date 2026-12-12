/**
 * Assignment list parser (/Assignments/StudentAssignmentListView.aspx,
 * captures fixtures 29/30/33/34).
 * Tile layout (gvTileRepeaterAssignment): the TITLE is Label3 (not lblTitle),
 * lesson in lblPayableAmount, lblDueDate WITHOUT time of day, lblTotalMarks,
 * submit state via lblsubmitted ("Submitted") OR an imgBtnSubmit anchor while
 * still open, lblSubmitDate, result in lblScore, lbtnViewAssignmentFile /
 * lbtnViewSolutionFile / lbtnViewSubmittedFile postbacks, lblComments.
 */
import { formatIsoLocal, parseLmsDateTime } from '../dates';
import type { PDocument } from '../dom';
import { normalizeTitle } from '../schemas';
import { isLoginPage } from './detect';
import { hasRepeater, isEmptyListFrame, parseSubmissionText, resolveCourseCode, tileIndexes, tilePostback, tileText } from './tileCommon';
import { SkippedRowSchema, type ListParseResult, type ParsedItem, type SkippedRow } from './models';

const REPEATER = 'gvTileRepeaterAssignment';

/** Parse one assignment tile; null when the tile has no title or no due date. */
export function parseAssignmentTile(
  doc: PDocument,
  index: number,
  courseCode: string,
): ParsedItem | null {
  const title = tileText(doc, REPEATER, 'Label3', index);
  if (!title) return null;
  const dueDate = parseLmsDateTime(tileText(doc, REPEATER, 'lblDueDate', index));
  if (!dueDate) return null;
  const submittedText = tileText(doc, REPEATER, 'lblsubmitted', index);
  const submitBtn = doc.getElementById(`MainContent_${REPEATER}_imgBtnSubmit_${index}`);
  const submission = parseSubmissionText(submittedText);
  const scoreRaw = tileText(doc, REPEATER, 'lblScore', index);
  const score = Number(scoreRaw);
  const marksRaw = tileText(doc, REPEATER, 'lblTotalMarks', index);
  const submitDate = tileText(doc, REPEATER, 'lblSubmitDate', index);
  const submitDateIso = parseLmsDateTime(submitDate);

  // Status: explicitly submitted wins; a live submit button means open (todo);
  // otherwise the window is gone and the LMS offers nothing to do (closed).
  const status = submission.submitted
    ? 'submitted'
    : submitBtn && !submitBtn.hasAttribute('disabled')
      ? 'todo'
      : 'closed';

  return {
    courseCode,
    type: 'assignment',
    title,
    normalizedTitle: normalizeTitle(title),
    // Assignment tiles have no start date: it opens when uploaded. The sync
    // layer records firstSeen as the opening date.
    startDate: submitDateIso ? formatIsoLocal(submitDateIso) : undefined,
    // Due dates have no time of day -> parseLmsDateTime gives end of day.
    dueDate: formatIsoLocal(dueDate),
    marks: marksRaw === '' || marksRaw === '-' ? undefined : (Number(marksRaw) || undefined),
    result: scoreRaw !== '' && Number.isFinite(score) ? score : undefined,
    status,
    postbackName: tilePostback(doc, REPEATER, 'lbtnViewAssignmentFile', index),
  };
}

export function parseAssignments(doc: PDocument, expectedCourseCode?: string): ListParseResult {
  if (isLoginPage(doc)) {
    return { outcome: 'login-required', reason: 'Login page detected' };
  }
  if (!hasRepeater(doc, 'gvTileRepeaterAssignment')) {
    // No tiles inside the list's empty table frame: the course simply has none.
    if (isEmptyListFrame(doc, 'gvTileRepeaterAssignment')) return { outcome: 'empty', reason: 'No assignments on this page' };
    return { outcome: 'unrecognised', reason: 'No gvTileRepeaterAssignment repeater found' };
  }
  const courseCode = resolveCourseCode(doc, expectedCourseCode);
  if (!courseCode) {
    return { outcome: 'unrecognised', reason: 'Cannot determine the course (no heading code)' };
  }
  const items: ParsedItem[] = [];
  const skipped: SkippedRow[] = [];
  for (const index of tileIndexes(doc, REPEATER)) {
    const title = tileText(doc, REPEATER, 'Label3', index);
    const parsed = parseAssignmentTile(doc, index, courseCode);
    if (parsed) {
      items.push(parsed);
    } else {
      skipped.push(
        SkippedRowSchema.parse({
          index,
          title,
          reason: title ? 'tile has no due date' : 'tile is empty',
        }),
      );
    }
  }
  if (items.length === 0 && skipped.length === 0) {
    return { outcome: 'empty', reason: 'No assignment tiles on the page' };
  }
  return { outcome: 'ok', data: { courseCode, items, skipped } };
}
