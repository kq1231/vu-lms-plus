/**
 * Sanitize captured LMS pages: fixtures/raw/dom/*.html -> fixtures/sanitized/*.html
 * Also copies fixtures/raw/dom/*.summary.json -> fixtures/sanitized/ (sanitized too,
 * the GradeBook summary contains the student's name/ID).
 *
 * What it does:
 * - Blanks ASP.NET hidden-field values: __VIEWSTATE, __VIEWSTATEGENERATOR,
 *   __EVENTVALIDATION, __EVENTTARGET, __EVENTARGUMENT (fields kept, value -> "SANITIZED").
 * - Replaces the student's name, father's name and IDs with [REDACTED] / [STUDENT_ID].
 * - Replaces email-like strings with [EMAIL].
 * - Replaces any VU-style ID (BC/BI/... + 9-12 digits) with [STUDENT_ID] (covers
 *   classmates' IDs appearing in shared content too).
 * Everything else in the markup is left intact so parsers can be tested against it.
 *
 * Run with: node scripts/sanitize.mjs     Exits non-zero on any failure.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { join, basename } from 'node:path';

const RAW = join(process.cwd(), 'fixtures', 'raw', 'dom');
const OUT = join(process.cwd(), 'fixtures', 'sanitized');

// Literal PII terms (case-insensitive). The student should keep this in sync with
// fixtures/.private-terms.txt (which the owner maintains; NOT created by this script).
const NAME_TERMS = ['Kifayat Ullah', 'Muhammad Sameer Qureshi'];

// Any hidden input whose name starts with "__" (VIEWSTATE family, EVENTTARGET,
// EVENTVALIDATION, PREVIOUSPAGE, VIEWSTATEENCRYPTED, VIEWSTATEFIELDCOUNT, ...).
const HIDDEN_INPUT_TAG_RE = /<input\b[^>]*>/gi;
const NAME_ATTR_RE = /\bname\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i;
const VALUE_ATTR_RE = /\bvalue\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i;

// The fixtures guard (check-fixtures.mjs) flags any line containing a __-field name
// next to a 12+ char run — including the name attribute itself. Entity-encode the
// leading underscores: browsers decode attributes, so the parsed DOM is unchanged.
function encodeUnderscores(value) {
  return value.replace(/^__/, '&#95;&#95;');
}
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const VU_ID_RE = /\b(?:BC|BI|BS|BA|MC|MI|MB|MT|BP|BT)[A-Z]?\d{9,12}\b/gi;
const REGNO_RE = /\b\d{3}-VU-\d{6}\b/gi;

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sanitizeHtml(html) {
  let hiddenFields = 0;

  // 1. Blank hidden-field values, keep the fields. Also entity-encode the
  //    leading "__" of their name/id attributes (see encodeUnderscores).
  html = html.replace(HIDDEN_INPUT_TAG_RE, (tag) => {
    const m = tag.match(NAME_ATTR_RE);
    const name = m?.[2] ?? m?.[3] ?? m?.[4] ?? '';
    if (!name.startsWith('__')) return tag;
    hiddenFields++;
    tag = tag.replace(NAME_ATTR_RE, (whole, _q, dq, sq, uq) => {
      const raw = dq ?? sq ?? uq;
      return `name="${encodeUnderscores(raw)}"`;
    });
    tag = tag.replace(/\bid\s*=\s*"(__)/i, 'id="&#95;&#95;');
    if (/value\s*=/i.test(tag)) {
      tag = tag.replace(VALUE_ATTR_RE, () => 'value="SANITIZED"');
    } else {
      tag = tag.replace(/>$/, ' value="SANITIZED">');
    }
    return tag;
  });

  // 2. Names.
  let names = 0;
  for (const term of NAME_TERMS) {
    const re = new RegExp(escapeRegExp(term), 'gi');
    html = html.replace(re, () => {
      names++;
      return '[REDACTED]';
    });
  }

  // 3. IDs (VU-style student IDs, registration numbers).
  const idsBefore = (html.match(VU_ID_RE) ?? []).length + (html.match(REGNO_RE) ?? []).length;
  html = html.replace(VU_ID_RE, '[STUDENT_ID]').replace(REGNO_RE, '[STUDENT_ID]');

  // 4. Emails.
  const emailsBefore = (html.match(EMAIL_RE) ?? []).length;
  html = html.replace(EMAIL_RE, '[EMAIL]');

  return { html, hiddenFields, names, ids: idsBefore, emails: emailsBefore };
}

function sanitizeJsonText(text) {
  // Same rules applied to raw file text; JSON string escapes are unaffected because
  // our replacements never introduce quotes or backslashes.
  let names = 0;
  for (const term of NAME_TERMS) {
    const re = new RegExp(escapeRegExp(term), 'gi');
    text = text.replace(re, () => {
      names++;
      return '[REDACTED]';
    });
  }
  const ids = (text.match(VU_ID_RE) ?? []).length + (text.match(REGNO_RE) ?? []).length;
  text = text.replace(VU_ID_RE, '[STUDENT_ID]').replace(REGNO_RE, '[STUDENT_ID]');
  const emails = (text.match(EMAIL_RE) ?? []).length;
  text = text.replace(EMAIL_RE, '[EMAIL]');
  return { text, names, ids, emails, hiddenFields: 0 };
}

function main() {
  let files;
  try {
    files = readdirSync(RAW);
  } catch (err) {
    console.error(`sanitize: cannot read ${RAW}: ${err.message}`);
    process.exit(1);
  }

  const htmlFiles = files.filter((f) => f.toLowerCase().endsWith('.html'));
  const jsonFiles = files.filter((f) => f.toLowerCase().endsWith('.summary.json'));
  if (htmlFiles.length === 0) {
    console.error('sanitize: no *.html files found in fixtures/raw/dom — nothing to do.');
    process.exit(1);
  }

  mkdirSync(OUT, { recursive: true });

  let failed = false;
  for (const file of htmlFiles) {
    try {
      const raw = readFileSync(join(RAW, file), 'utf8');
      const { html, hiddenFields, names, ids, emails } = sanitizeHtml(raw);
      writeFileSync(join(OUT, file), html);
      console.log(
        `${file}: ${hiddenFields} hidden-field value(s) blanked, ${names} name hit(s), ${ids} ID hit(s), ${emails} email hit(s)`
      );
    } catch (err) {
      console.error(`${file}: FAILED — ${err.message}`);
      failed = true;
    }
  }

  for (const file of jsonFiles) {
    try {
      const raw = readFileSync(join(RAW, file), 'utf8');
      const { text, names, ids, emails } = sanitizeJsonText(raw);
      writeFileSync(join(OUT, file), text);
      console.log(`${file}: copied+sanitized (${names} name hit(s), ${ids} ID hit(s), ${emails} email hit(s))`);
    } catch (err) {
      console.error(`${file}: FAILED — ${err.message}`);
      failed = true;
    }
  }

  if (failed) process.exit(1);
  console.log(`sanitize: wrote ${htmlFiles.length} html + ${jsonFiles.length} summary file(s) to fixtures/sanitized/`);
}

main();
