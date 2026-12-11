/**
 * Announcements parsers (/Announcements/AnnouncementsList.aspx, captures
 * 27/28 + api/27, api/28). The list page carries every header statically:
 * `div.accordion-header` with onclick="toggleAccordion('itemId','index')",
 * a title span and a trailing date like "Dec 04, 2026". Bodies load via the
 * page method LoadAnnouncementDetailsWebMethod -> {d: "<html>"}; the `d`
 * string is parsed into plain text here (api/27, api/28). Already-loaded
 * bodies found in the captured page (Content_N divs) are picked up too.
 */
import { parseHtml, textOf, type PChild, type PDocument, type PElement } from '../dom';
import { formatIsoLocal, parseLmsDate, parseLmsDateTime } from '../dates';
import { isLoginPage } from './detect';
import { resolveCourseCode } from './tileCommon';
import {
  type AnnouncementBodyParseResult,
  type AnnouncementLink,
  type AnnouncementHeader,
  type AnnouncementListParseResult,
} from './models';

const ONCLICK_RE = /toggleAccordion\(\s*'([^']+)'\s*,\s*'(\d+)'\s*\)/;

/** Parse one accordion header; null when it carries no itemId or title. */
export function parseAnnouncementHeader(header: PElement): {
  itemId: string;
  index: number;
  title: string;
  postedDate: string;
} | null {
  const onclick = header.getAttribute('onclick') ?? '';
  const m = ONCLICK_RE.exec(onclick);
  if (!m) return null;
  let title = '';
  let postedDate = '';
  for (const span of header.querySelectorAll('span')) {
    const text = textOf(span);
    if (!text) continue;
    if (parseLmsDate(text)) postedDate = text;
    else if (!title) title = text;
  }
  // Fallback: whole header text with a trailing date stripped.
  if (!title) {
    const whole = textOf(header);
    title = whole.replace(/,?\s*[A-Za-z]{3}\s+\d{1,2},\s*\d{4}\s*$/, '').trim();
  }
  if (!title) return null;
  const date = parseLmsDateTime(postedDate) ?? parseLmsDateTime(title);
  return {
    itemId: m[1]!,
    index: Number(m[2]),
    title,
    // Posted dates have no time of day -> end-of-day ISO local.
    postedDate: date ? formatIsoLocal(date) : '',
  };
}

const BLOCK_TAGS = new Set(['p', 'div', 'li', 'ul', 'ol', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'tr', 'table', 'blockquote']);

function nodeLines(node: { childNodes: Iterable<PChild & Partial<PElement>> }, out: string[]): void {
  for (const child of node.childNodes) {
    if (child.nodeType === 3) {
      out.push(child.textContent.replace(/[ \t\r\n]+/g, ' '));
    } else if (child.nodeType === 1) {
      const el = child as PElement;
      const tag = el.tagName?.toLowerCase() ?? '';
      if (tag === 'br') {
        out.push('\n');
        continue;
      }
      const block = BLOCK_TAGS.has(tag);
      if (block && out.length > 0 && !out[out.length - 1]!.endsWith('\n')) out.push('\n');
      if (typeof el.childNodes !== 'undefined') nodeLines(el, out);
      else out.push(el.textContent ?? '');
      if (block) out.push('\n');
    }
  }
}

/** Convert announcement body HTML to readable plain text (paragraphs kept). */
export function htmlToPlainText(html: string): string {
  try {
    // Wrap in a div so bare fragments and plain text parse into a walkable tree.
    const doc = parseHtml(`<div id="vulp_wrap">${html}</div>`);
    const root = doc.querySelector('#vulp_wrap');
    if (!root) return '';
    const parts: string[] = [];
    nodeLines(root, parts);
    return parts
      .join('')
      .split('\n')
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .filter((line) => line.length > 0)
      .join('\n');
  } catch {
    // Malformed fragments must not take the sync down.
    return '';
  }
}

/** Links (href + text) inside an announcement body; javascript: URLs are dropped. */
export function extractLinks(html: string): AnnouncementLink[] {
  try {
    const doc = parseHtml(`<div id="vulp_wrap">${html}</div>`);
    const root = doc.querySelector('#vulp_wrap');
    if (!root) return [];
    const links: AnnouncementLink[] = [];
    const seen = new Set<string>();
    for (const anchor of root.querySelectorAll('a[href]')) {
      const href = (anchor.getAttribute('href') ?? '').trim();
      if (!href || /^\s*javascript:/i.test(href) || seen.has(href)) continue;
      seen.add(href);
      links.push({ href, text: textOf(anchor) || href });
    }
    return links;
  } catch {
    return [];
  }
}

/** Parse the `{d: html}` page-method payload for one announcement. */
export function parseAnnouncementBody(itemId: string, dHtml: string): AnnouncementBodyParseResult {
  return { itemId, text: htmlToPlainText(dHtml), links: extractLinks(dHtml) };
}

/** Parse the announcements list page: headers, any loaded bodies, Load More. */
export function parseAnnouncements(
  doc: PDocument,
  expectedCourseCode?: string,
): AnnouncementListParseResult {
  if (isLoginPage(doc)) {
    return { outcome: 'login-required', reason: 'Login page detected' };
  }
  const headers: AnnouncementHeader[] = [];
  const loadedBodies: AnnouncementBodyParseResult[] = [];
  for (const header of doc.querySelectorAll('div.accordion-header')) {
    const parsed = parseAnnouncementHeader(header);
    if (parsed) headers.push(parsed);
  }
  if (!doc.getElementById('MainContent_updatePanel') && headers.length === 0) {
    return { outcome: 'unrecognised', reason: 'No announcement accordion headers found' };
  }
  // Bodies already present in the DOM (after the user expanded them): walk the
  // live element's own children — its textContent is not HTML.
  for (const el of doc.querySelectorAll('[id^="MainContent_accordionRepeater_Content_"]')) {
    const index = Number(/Content_(\d+)$/.exec(el.id)?.[1] ?? -1);
    const parts: string[] = [];
    nodeLines(el, parts);
    const text = parts
      .join('')
      .split('\n')
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .filter((line) => line.length > 0)
      .join('\n');
    const header = headers.find((h) => h.index === index);
    if (header && text) loadedBodies.push({ itemId: header.itemId, text, links: [] });
  }
  const courseCode = resolveCourseCode(doc, expectedCourseCode) ?? '';
  const canLoadMore = doc.getElementById('MainContent_btnLoadMore') !== null;
  if (headers.length === 0) {
    return { outcome: 'empty', reason: 'No announcement headers found' };
  }
  return {
    outcome: 'ok',
    data: { courseCode, headers, loadedBodies, canLoadMore },
  };
}
