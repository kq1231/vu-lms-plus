/**
 * GDB list parser (/GDB/Default.aspx, capture fixture 24).
 * Tile layout (gvTileRepeaterGDB): lblTitle, Total Marks VALUE in Label9,
 * start date VALUE in Label4, end date VALUE in Label3 (no times of day),
 * lblStatus ("Closed"/"Open"), lblSubmissionStatus, lbtnView postback,
 * "Result:" label (Label7) whose value span was not rendered in the capture —
 * parsed only when present.
 */
import { formatIsoLocal, parseLmsDateTime } from '../dates';
import type { PDocument } from '../dom';
import { normalizeTitle } from '../schemas';
import { isLoginPage } from './detect';
import { hasRepeater, isEmptyListFrame, parseSubmissionText, resolveCourseCode, tileIndexes, tilePostback, tileText } from './tileCommon';
import { SkippedRowSchema, type ListParseResult, type ParsedItem, type SkippedRow } from './models';

const REPEATER = 'gvTileRepeaterGDB';

/** Parse one GDB tile; null when the tile has no title or no end date. */
export function parseGdbTile(doc: PDocument, index: number, courseCode: string): ParsedItem | null {
  const title = tileText(doc, REPEATER, 'lblTitle', index);
  if (!title) return null;
  const endDate = parseLmsDateTime(tileText(doc, REPEATER, 'Label3', index));
  const startDate = parseLmsDateTime(tileText(doc, REPEATER, 'Label4', index));
  if (!endDate && !startDate) return null;
  const submission = parseSubmissionText(tileText(doc, REPEATER, 'lblSubmissionStatus', index));
  const lmsStatus = tileText(doc, REPEATER, 'lblStatus', index);
  const marksRaw = tileText(doc, REPEATER, 'Label9', index);

  return {
    courseCode,
    type: 'gdb',
    title,
    normalizedTitle: normalizeTitle(title),
    startDate: startDate ? formatIsoLocal(startDate) : undefined,
    // GDB dates have no time of day -> end of day.
    dueDate: formatIsoLocal((endDate ?? startDate)!),
    marks: marksRaw === '' || marksRaw === '-' ? undefined : (Number(marksRaw) || undefined),
    result: undefined, // result value span not observed in the capture
    status: submission.submitted ? 'submitted' : lmsStatus === 'Closed' ? 'closed' : 'todo',
    postbackName: tilePostback(doc, REPEATER, 'lbtnView', index),
  };
}

export function parseGdbs(doc: PDocument, expectedCourseCode?: string): ListParseResult {
  if (isLoginPage(doc)) {
    return { outcome: 'login-required', reason: 'Login page detected' };
  }
  if (!hasRepeater(doc, 'gvTileRepeaterGDB')) {
    // No tiles inside the list's empty table frame: the course simply has none.
    if (isEmptyListFrame(doc, 'gvTileRepeaterGDB')) return { outcome: 'empty', reason: 'No GDBs on this page' };
    return { outcome: 'unrecognised', reason: 'No gvTileRepeaterGDB repeater found' };
  }
  const courseCode = resolveCourseCode(doc, expectedCourseCode);
  if (!courseCode) {
    return { outcome: 'unrecognised', reason: 'Cannot determine the course (no heading code)' };
  }
  const items: ParsedItem[] = [];
  const skipped: SkippedRow[] = [];
  for (const index of tileIndexes(doc, REPEATER)) {
    const title = tileText(doc, REPEATER, 'lblTitle', index);
    const parsed = parseGdbTile(doc, index, courseCode);
    if (parsed) {
      items.push(parsed);
    } else {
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
    return { outcome: 'empty', reason: 'No GDB tiles on the page' };
  }
  return { outcome: 'ok', data: { courseCode, items, skipped } };
}
