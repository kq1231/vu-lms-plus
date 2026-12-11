/**
 * LMS fetch/postback mechanics for the sync engine (M3 approach A, verified
 * live in M0.4 — LMS_FINDINGS §6):
 *
 * - A sync ALWAYS starts from a fresh GET of /Home.aspx; a direct GET of a
 *   listing page is redirected to Home by the site.
 * - A postback copies EVERY hidden input of the Home form as-is (never any
 *   visible field — passwords are never read), validates the control name
 *   against the read-only allowlist, then POSTs url-encoded to the Home URL.
 *   Image buttons add `<name>.x=1` / `<name>.y=1`; postback links post
 *   `__EVENTTARGET=<name>&__EVENTARGUMENT=`.
 * - Announcement bodies come from the ASP.NET page method (JSON, `d` field).
 *
 * Every request is sequential (the engine awaits), has an AbortController
 * timeout, and returns the FINAL document after redirects.
 */
import {
  ANNOUNCEMENT_METHOD_PATH,
  checkPostbackControl,
  isAnnouncementMethodPath,
} from '@/core/sync/allowlist';
import type { PDocument } from '@/core/dom';
import { extractLinks, htmlToPlainText } from '@/core/parsers/announcements';
import type { AnnouncementLink } from '@/core/parsers/models';

const DEFAULT_TIMEOUT_MS = 20_000;
export const HOME_PATH = '/Home.aspx';

/** Parse an HTML string with the browser's own DOMParser (same-origin page). */
export function parseHtmlDocument(html: string): PDocument {
  return new DOMParser().parseFromString(html, 'text/html') as unknown as PDocument;
}

export class FetchError extends Error {
  constructor(message: string, readonly httpStatus?: number) {
    super(message);
  }
}

/** fetch with a hard timeout; returns the response text + final URL. */
export async function fetchText(
  url: string,
  init: RequestInit,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<{ text: string; finalUrl: string; status: number }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const text = await response.text();
    return { text, finalUrl: response.url, status: response.status };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new FetchError(`Request timed out after ${timeoutMs} ms: ${url}`);
    }
    throw new FetchError(`Network error: ${String(err)}`);
  } finally {
    clearTimeout(timer);
  }
}

export interface PostedPage {
  doc: PDocument;
  finalUrl: string;
  status: number;
  html: string;
}

/** True when a fetched page is the login page (session expired). */
export function isLoginDocument(doc: PDocument, finalUrl: string): boolean {
  const loginMarkers =
    doc.getElementById('txtStudentID') !== null ||
    doc.getElementById('ibtnLogin') !== null ||
    doc.getElementById('txtPassword') !== null;
  return loginMarkers || /LMS_LP\.aspx/i.test(finalUrl);
}

export class SignInRequiredError extends Error {
  constructor() {
    super('The LMS session has expired (sign-in page detected).');
  }
}

/** GET a page and parse it; throws SignInRequiredError on a login page. */
export async function fetchPage(url: string, timeoutMs?: number): Promise<PostedPage> {
  const { text, finalUrl, status } = await fetchText(url, { method: 'GET' }, timeoutMs);
  const doc = parseHtmlDocument(text);
  if (isLoginDocument(doc, finalUrl)) throw new SignInRequiredError();
  return { doc, finalUrl, status, html: text };
}

/** Hidden input name/value pairs of the page's main form, in DOM order. */
export function hiddenInputsOf(doc: PDocument): Array<[string, string]> {
  const form = doc.querySelector('form');
  if (!form) return [];
  const pairs: Array<[string, string]> = [];
  // querySelectorAll over the form; only type=hidden inputs are copied, so
  // password/visible fields can never end up in a request.
  for (const input of form.querySelectorAll('input[type="hidden"]')) {
    const name = input.getAttribute('name');
    if (!name) continue;
    pairs.push([name, input.getAttribute('value') ?? '']);
  }
  return pairs;
}

const DANGEROUS_HIDDEN_RE = /pass|pwd|secret|token/i;

export interface PostbackOptions {
  /** Where to POST (the URL the Home form came from). */
  actionUrl?: string;
  timeoutMs?: number;
}

/**
 * Simulate clicking one read-only Home control. `control` is the postback
 * name from the M2 Home parser; `mode` is 'image' for input[type=image]
 * buttons (.x/.y coordinates) and 'link' for __doPostBack anchors
 * (__EVENTTARGET). The control name is validated against the allowlist
 * BEFORE anything is sent.
 */
export async function postbackToPage(
  doc: PDocument,
  controlName: string,
  mode: 'image' | 'link',
  options: PostbackOptions = {},
): Promise<PostedPage> {
  const check = checkPostbackControl(controlName);
  if (!check.allowed) {
    throw new FetchError(`Refused to post non-allowlisted control: ${check.reason}`);
  }
  const params = new URLSearchParams();
  for (const [name, value] of hiddenInputsOf(doc)) {
    // Defense in depth: never copy a hidden field whose name smells like a
    // credential even if a broken page carried one.
    if (DANGEROUS_HIDDEN_RE.test(name)) continue;
    params.append(name, value);
  }
  if (mode === 'image') {
    params.append(`${controlName}.x`, '1');
    params.append(`${controlName}.y`, '1');
  } else {
    params.append('__EVENTTARGET', controlName);
    params.append('__EVENTARGUMENT', '');
  }
  const url = options.actionUrl ?? HOME_PATH;
  const { text, finalUrl, status } = await fetchText(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    },
    options.timeoutMs,
  );
  const page = parseHtmlDocument(text);
  if (isLoginDocument(page, finalUrl)) throw new SignInRequiredError();
  return { doc: page, finalUrl, status, html: text };
}

export interface AnnouncementBody {
  itemId: string;
  text: string;
  links: AnnouncementLink[];
}

/**
 * Fetch one announcement body through the page method. The endpoint is
 * validated against the allowlist's single fixed path; the itemId is passed
 * inside the JSON body only.
 */
export async function fetchAnnouncementBody(
  itemId: string,
  timeoutMs?: number,
): Promise<AnnouncementBody> {
  if (!isAnnouncementMethodPath(ANNOUNCEMENT_METHOD_PATH)) {
    throw new FetchError('Announcement page-method path failed the allowlist');
  }
  const { text, status } = await fetchText(
    ANNOUNCEMENT_METHOD_PATH,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ itemId }),
    },
    timeoutMs,
  );
  if (status !== 200) {
    throw new FetchError(`Announcement page method returned HTTP ${status}`, status);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new FetchError('Announcement page method returned non-JSON');
  }
  const d = typeof parsed === 'object' && parsed !== null ? (parsed as { d?: unknown }).d : null;
  if (typeof d !== 'string') {
    throw new FetchError('Announcement page method response has no "d" HTML field');
  }
  return { itemId, text: htmlToPlainText(d), links: extractLinks(d) };
}
