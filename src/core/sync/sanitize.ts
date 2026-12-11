/**
 * Runtime sanitizer for the "Export debug capture" feature (plan M3 / §3):
 * a failed LMS page can be downloaded as a SANITIZED HTML copy so a classmate
 * can report a broken parse without leaking personal data.
 *
 * Rules ported from scripts/sanitize.mjs (the fixture sanitizer), plus the
 * runtime-only rules the script cannot do offline:
 * - script contents are removed (the export must carry no live code);
 * - the logged-in header "NAME (STUDENT-ID)" pattern is redacted, because the
 *   student's name cannot be known from a fixed list at runtime.
 * Names/ids of hidden fields are kept verbatim; only their VALUES are blanked
 * (the M2 findings: flagging names was a false positive).
 *
 * `auditSanitized` re-checks the output with the same logic as
 * `npm run check:fixtures`, so an export that passes here would pass the
 * fixture guard too.
 */

export interface SanitizeReport {
  hiddenFields: number;
  ids: number;
  emails: number;
  nameHeaders: number;
  scripts: number;
}

const HIDDEN_INPUT_TAG_RE = /<input\b[^>]*>/gi;
const NAME_ATTR_RE = /\bname\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i;
const VALUE_ATTR_RE = /\bvalue\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i;
const SCRIPT_TAG_RE = /<script\b[^>]*>[\s\S]*?<\/script\s*>/gi;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
/** VU-style student IDs: BC210404214, BI2019876543, ... */
const VU_ID_RE = /\b(?:BC|BI|BS|BA|MC|MI|MB|MT|BP|BT)[A-Z]?\d{9,12}\b/gi;
/** Registration numbers like 123-VU-045678. */
const REGNO_RE = /\b\d{3}-VU-\d{6}\b/gi;
/**
 * The logged-in page header shows the student as "NAME (BC210404214)".
 * Remove the whole "name + id" phrase at runtime (the script version uses a
 * private-terms list that does not exist in the shipped extension).
 */
const NAME_ID_HEADER_RE =
  /\b[A-Za-z][A-Za-z .'`’-]{1,60}\s*\(\s*(?:BC|BI|BS|BA|MC|MI|MB|MT|BP|BT)[A-Z]?\d{9,12}\s*\)/g;

function blankHiddenValue(tag: string, counter: { n: number }): string {
  const nameMatch = tag.match(NAME_ATTR_RE);
  const name = nameMatch?.[2] ?? nameMatch?.[3] ?? nameMatch?.[4] ?? '';
  if (!name.startsWith('__')) return tag;
  counter.n += 1;
  if (/value\s*=/i.test(tag)) {
    return tag.replace(VALUE_ATTR_RE, () => 'value="SANITIZED"');
  }
  return tag.replace(/\/?>$/, ' value="SANITIZED">');
}

/** Sanitize one HTML string for export; counts what was removed. */
export function sanitizeHtmlForExport(html: string): { html: string; report: SanitizeReport } {
  const report: SanitizeReport = { hiddenFields: 0, ids: 0, emails: 0, nameHeaders: 0, scripts: 0 };
  let out = html;

  out = out.replace(SCRIPT_TAG_RE, () => {
    report.scripts += 1;
    return '<script></script>';
  });

  const hiddenCounter = { n: 0 };
  out = out.replace(HIDDEN_INPUT_TAG_RE, (tag) => blankHiddenValue(tag, hiddenCounter));
  report.hiddenFields = hiddenCounter.n;

  out = out.replace(NAME_ID_HEADER_RE, () => {
    report.nameHeaders += 1;
    return '[REDACTED] ([STUDENT_ID])';
  });
  out = out.replace(VU_ID_RE, () => {
    report.ids += 1;
    return '[STUDENT_ID]';
  });
  out = out.replace(REGNO_RE, () => {
    report.ids += 1;
    return '[STUDENT_ID]';
  });
  out = out.replace(EMAIL_RE, () => {
    report.emails += 1;
    return '[EMAIL]';
  });

  return { html: out, report };
}

/**
 * Re-check sanitized text with check:fixtures logic (minus the private-terms
 * list, which the runtime does not have): any finding means the export is
 * NOT safe to share.
 */
export function auditSanitized(text: string): string[] {
  const findings: string[] = [];
  for (const match of text.matchAll(HIDDEN_INPUT_TAG_RE)) {
    const tag = match[0];
    const nameMatch = tag.match(NAME_ATTR_RE);
    const name = nameMatch?.[2] ?? nameMatch?.[3] ?? nameMatch?.[4] ?? '';
    if (!name.startsWith('__')) continue;
    const valueMatch = tag.match(VALUE_ATTR_RE);
    const value = valueMatch?.[2] ?? valueMatch?.[3] ?? valueMatch?.[4] ?? '';
    if (value.length > 12 && value !== 'SANITIZED') {
      findings.push(`unsanitized hidden-field value "${name}"`);
    }
  }
  // Fresh regexes per call: /g regexes are stateful (lastIndex), and reusing
  // the module-level ones for .test() would skip matches across calls.
  const emailOnce = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
  const idOnce = /\b(?:BC|BI|BS|BA|MC|MI|MB|MT|BP|BT)[A-Z]?\d{9,12}\b/i;
  const regnoOnce = /\b\d{3}-VU-\d{6}\b/i;
  // Long hidden-field values smuggled through JSON/JS strings.
  if (/"(?:__VIEWSTATE(?:GENERATOR)?|__EVENTVALIDATION|__PREVIOUSPAGE)"?\s*:\s*"[A-Za-z0-9+/=_-]{12,}"/i.test(text)) {
    findings.push('long hidden-field value in a quoted string');
  }
  if (emailOnce.test(text.replace(/\[EMAIL\]/g, ''))) findings.push('email-like string');
  if (idOnce.test(text.replace(/\[STUDENT_ID\]/g, ''))) findings.push('student-ID-like string');
  if (regnoOnce.test(text.replace(/\[STUDENT_ID\]/g, ''))) findings.push('registration-number-like string');
  if (new RegExp(NAME_ID_HEADER_RE.source).test(text)) {
    findings.push('name + student-ID header pattern');
  }
  for (const script of text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)) {
    if (script[1]!.trim() !== '') findings.push('non-empty script contents');
  }
  return findings;
}

export interface ExportResult {
  html: string;
  /** True when the audit found nothing after sanitizing. */
  ok: boolean;
  findings: string[];
  report: SanitizeReport;
}

/** Sanitize, audit, and refuse to hand out anything that still has findings. */
export function prepareDebugExport(html: string): ExportResult {
  const { html: sanitized, report } = sanitizeHtmlForExport(html);
  const findings = auditSanitized(sanitized);
  return { html: sanitized, ok: findings.length === 0, findings, report };
}
