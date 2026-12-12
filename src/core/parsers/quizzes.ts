/**
 * Quiz list parser (/Quiz/QuizList.aspx, capture fixture 26).
 * Tile layout (gvTileRepeaterQuiz): lblTitle, lblTrackingLessonNo (reading
 * dependency), lblStartDate/lblEndDate WITH times of day, lblTotalMarks,
 * lblStatus ("Closed"/"-"), lblSubmitted ("Submitted[Submit Date: ...]" /
 * "Result Declared"/"-"), lblGetMarks (result, often empty).
 */
import { formatIsoLocal, parseLmsDateTime } from '../dates';
import type { PDocument } from '../dom';
import { normalizeTitle } from '../schemas';
import { isLoginPage } from './detect';
import {
  hasRepeater,
  isEmptyListFrame,
  parseSubmissionText,
  resolveCourseCode,
  tileIndexes,
  tilePostback,
  tileText,
} from './tileCommon';
import { SkippedRowSchema, type ListParseResult, type ParsedItem, type SkippedRow } from './models';

const REPEATER = 'gvTileRepeaterQuiz';

/** Parse one quiz tile; null when the tile has no title or no dates. */
export function parseQuizTile(doc: PDocument, index: number, courseCode: string): ParsedItem | null {
  const title = tileText(doc, REPEATER, 'lblTitle', index);
  if (!title) return null;
  const endDate = parseLmsDateTime(tileText(doc, REPEATER, 'lblEndDate', index));
  const startDate = parseLmsDateTime(tileText(doc, REPEATER, 'lblStartDate', index));
  if (!endDate && !startDate) return null;
  const submission = parseSubmissionText(tileText(doc, REPEATER, 'lblSubmitted', index));
  const lmsStatus = tileText(doc, REPEATER, 'lblStatus', index);
  const marksRaw = tileText(doc, REPEATER, 'lblTotalMarks', index);
  const resultRaw = tileText(doc, REPEATER, 'lblGetMarks', index);
  const result = Number(resultRaw);

  return {
    courseCode,
    type: 'quiz',
    title,
    normalizedTitle: normalizeTitle(title),
    startDate: startDate ? formatIsoLocal(startDate) : undefined,
    // Quiz end dates carry a time of day; keep it (fallback: start date).
    dueDate: formatIsoLocal((endDate ?? startDate)!),
    marks: marksRaw === '' || marksRaw === '-' ? undefined : (Number(marksRaw) || undefined),
    result: resultRaw !== '' && Number.isFinite(result) ? result : undefined,
    status: submission.submitted ? 'submitted' : lmsStatus === 'Closed' ? 'closed' : 'todo',
    postbackName: tilePostback(doc, REPEATER, 'lbtnViewQuiz', index),
  };
}

export function parseQuizzes(doc: PDocument, expectedCourseCode?: string): ListParseResult {
  if (isLoginPage(doc)) {
    return { outcome: 'login-required', reason: 'Login page detected' };
  }
  if (!hasRepeater(doc, 'gvTileRepeaterQuiz')) {
    // No tiles inside the list's empty table frame: the course simply has none.
    if (isEmptyListFrame(doc, 'gvTileRepeaterQuiz')) return { outcome: 'empty', reason: 'No quizzes on this page' };
    return { outcome: 'unrecognised', reason: 'No gvTileRepeaterQuiz repeater found' };
  }
  const courseCode = resolveCourseCode(doc, expectedCourseCode);
  if (!courseCode) {
    return { outcome: 'unrecognised', reason: 'Cannot determine the course (no heading code)' };
  }
  const items: ParsedItem[] = [];
  const skipped: SkippedRow[] = [];
  for (const index of tileIndexes(doc, REPEATER)) {
    const title = tileText(doc, REPEATER, 'lblTitle', index);
    const parsed = parseQuizTile(doc, index, courseCode);
    if (parsed) {
      items.push(parsed);
    } else {
      const hasDates =
        tileText(doc, REPEATER, 'lblEndDate', index) || tileText(doc, REPEATER, 'lblStartDate', index);
      skipped.push(
        SkippedRowSchema.parse({
          index,
          title,
          reason: title ? 'tile has no start or end date' : 'tile is empty',
        }),
      );
    }
  }
  if (items.length === 0 && skipped.length === 0) {
    return { outcome: 'empty', reason: 'No quiz tiles on the page' };
  }
  return { outcome: 'ok', data: { courseCode, items, skipped } };
}
