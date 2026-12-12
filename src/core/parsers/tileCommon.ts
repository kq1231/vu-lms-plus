/**
 * Shared helpers for the ASP.NET tile repeaters (`gvTileRepeater*`):
 * finding tiles, reading labeled fields inside a tile, and splitting the
 * "SubmittedSubmit Date: Nov 05,2026 01:50 PM" style submission texts.
 */
import { textOf, type PDocument, type PElement } from '../dom';
import { formatIsoLocal, parseLmsDateTime } from '../dates';
import { extractCourseCode } from './detect';

/** Does the page contain any tile of this repeater? (The repeaters have no container id of their own.) */
export function hasRepeater(doc: PDocument, repeater: string): boolean {
  return doc.querySelector(`[id^="MainContent_${repeater}_"]`) !== null;
}

/**
 * The list page loaded fine but the course has nothing of this kind: the LMS
 * then renders only the empty table frame (`MainContent_divRecord`, header
 * row, no tiles). Captured for an empty quiz and assignment list (fixtures
 * 46-48); the GDB list uses the same frame.
 */
export function isEmptyListFrame(doc: PDocument, repeater: string): boolean {
  return (
    doc.getElementById('MainContent_divRecord') !== null &&
    doc.querySelector(`[id^="MainContent_${repeater}_"]`) === null
  );
}

/** Tile indexes (0-based) present for a repeater, from its pnl_N containers. */
export function tileIndexes(doc: PDocument, repeater: string): number[] {
  const indexes = new Set<number>();
  for (const el of doc.querySelectorAll(`[id^="MainContent_${repeater}_pnl_"]`)) {
    const m = new RegExp(`^MainContent_${repeater}_pnl_(\\d+)$`).exec(el.id);
    if (m) indexes.add(Number(m[1]));
  }
  return [...indexes].sort((a, b) => a - b);
}

/** A labeled field inside tile `index` of `repeater` (e.g. lblTitle_3). */
export function tileField(
  doc: PDocument,
  repeater: string,
  field: string,
  index: number,
): PElement | null {
  return doc.getElementById(`MainContent_${repeater}_${field}_${index}`);
}

export function tileText(
  doc: PDocument,
  repeater: string,
  field: string,
  index: number,
): string {
  return textOf(tileField(doc, repeater, field, index));
}

/** Extract the postback name from an element's name or __doPostBack href. */
export function tilePostback(
  doc: PDocument,
  repeater: string,
  field: string,
  index: number,
): string | undefined {
  const el = tileField(doc, repeater, field, index);
  if (!el) return undefined;
  const name = el.getAttribute('name');
  if (name) return name;
  const href = el.getAttribute('href');
  const m = href ? /__doPostBack\('([^']+)'/g.exec(href) : null;
  return m ? m[1]! : undefined;
}

export interface SubmissionInfo {
  submitted: boolean;
  /** ISO local datetime of the submit date, when the text carries one. */
  submitDate: string | undefined;
  resultDeclared: boolean;
}

/**
 * Parse submission status texts:
 * "Submitted", "SubmittedSubmit Date: Nov 05,2026 01:50 PM",
 * "Result Declared", "-" (not submitted yet).
 */
export function parseSubmissionText(raw: string): SubmissionInfo {
  const text = raw.trim();
  const resultDeclared = /result declared/i.test(text);
  const submitted = /^submitted/i.test(text) || resultDeclared;
  let submitDate: string | undefined;
  const dateMatch = /Submit Date:\s*(.+)$/i.exec(text);
  if (dateMatch) {
    const parsed = parseLmsDateTime(dateMatch[1]!.trim());
    if (parsed) submitDate = formatIsoLocal(parsed);
  }
  return { submitted, submitDate, resultDeclared };
}

/** Course code from the page's `h3.m-subheader__title` heading, or null. */
export function headingCourseCode(doc: PDocument): string | null {
  const heading = doc.querySelector('h3.m-subheader__title');
  return heading ? extractCourseCode(textOf(heading)) : null;
}

/** Resolve which course a list page belongs to (explicit arg wins over heading). */
export function resolveCourseCode(
  doc: PDocument,
  expected: string | undefined,
): string | null {
  if (expected && expected.trim()) return expected.trim().toUpperCase();
  return headingCourseCode(doc);
}
