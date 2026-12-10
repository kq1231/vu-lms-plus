/**
 * Guard against personal data reaching the repo through fixtures/.
 * Scans every file under fixtures/ (excluding raw/ and .private-terms.txt)
 * and fails on: student-ID-like patterns, emails, long hidden-field values
 * (__VIEWSTATE / __EVENTVALIDATION), or any term listed in
 * fixtures/.private-terms.txt (gitignored, one term per line).
 *
 * Run with: npm run check:fixtures   (also wired as a pre-commit hook)
 */
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

const root = join(process.cwd(), 'fixtures');
const findings = [];

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
// VU-style student/registration IDs: e.g. BC210404214, BI2019876543
const STUDENT_ID_RE = /\b(?:BC|BI|BS|BA|MC|MI|MB|MT|BP|BT)[A-Z]?\d{9,12}\b/;
const HIDDEN_FIELD_RE =
  /__VIEWSTATE(?:GENERATOR)?|__EVENTVALIDATION|__EVENTTARGET|__EVENTARGUMENT|__PREVIOUSPAGE/i;
// Hidden <input> tags are judged by VALUE (fixed in M2: flagging the NAMES
// like name="__EVENTVALIDATION" was a false positive — the sanitizer keeps
// names verbatim and blanks values to "SANITIZED").
const INPUT_TAG_RE = /<input\b[^>]*>/gi;
const INPUT_NAME_RE = /\bname\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i;
const INPUT_VALUE_RE = /\bvalue\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i;
const SANITIZED_PLACEHOLDER = 'SANITIZED';
// JSON/JS leaks of the hidden-field family: "__VIEWSTATE": "<long value>".
const JSON_HIDDEN_VALUE_RE = /(?:__VIEWSTATE(?:GENERATOR)?|__EVENTVALIDATION|__PREVIOUSPAGE)"?\s*:\s*"([A-Za-z0-9+/=_-]{12,})"/i;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else yield p;
  }
}

function privateTerms() {
  const p = join(root, '.private-terms.txt');
  if (!existsSync(p)) return [];
  return readFileSync(p, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3 && !l.startsWith('#'));
}

if (!existsSync(root)) {
  console.log('check:fixtures: no fixtures/ directory, nothing to check.');
  process.exit(0);
}

const terms = privateTerms();
const textExts = new Set(['.html', '.htm', '.txt', '.json', '.md', '.js', '.ts']);

for (const file of walk(root)) {
  const rel = relative(process.cwd(), file).replaceAll('\\', '/');
  if (rel.includes('/raw/') || rel.includes('.private-terms.txt')) continue;
  if (!textExts.has(extname(file).toLowerCase())) continue;
  const content = readFileSync(file, 'utf8');
  const lines = content.split(/\r?\n/);

  const lineOf = (index) => content.slice(0, index).split('\n').length;

  // 1. Hidden-field VALUES: inspect each <input> tag's value attribute.
  for (const match of content.matchAll(INPUT_TAG_RE)) {
    const tag = match[0];
    const name = tag.match(INPUT_NAME_RE);
    const fieldName = name?.[2] ?? name?.[3] ?? name?.[4] ?? '';
    if (!fieldName.startsWith('__')) continue;
    const value = tag.match(INPUT_VALUE_RE);
    const raw = value?.[2] ?? value?.[3] ?? value?.[4] ?? '';
    if (raw.length > 12 && raw !== SANITIZED_PLACEHOLDER)
      findings.push(`${rel}:${lineOf(match.index)}: unsanitized hidden-field value "${fieldName}"`);
  }

  // 2. Hidden-field values quoted in JSON summaries.
  lines.forEach((line, i) => {
    const at = `${rel}:${i + 1}`;
    if (EMAIL_RE.test(line)) findings.push(`${at}: email-like string`);
    const id = line.match(STUDENT_ID_RE);
    if (id) findings.push(`${at}: student-ID-like string "${id[0]}"`);
    const jsonLeak = line.match(JSON_HIDDEN_VALUE_RE);
    if (jsonLeak) findings.push(`${at}: long hidden-field value (__VIEWSTATE family)`);
    for (const t of terms) {
      if (line.includes(t)) findings.push(`${at}: private term from .private-terms.txt`);
    }
  });
}

if (findings.length) {
  console.error(`check:fixtures FAILED — ${findings.length} finding(s):`);
  for (const f of findings) console.error('  ' + f);
  process.exit(1);
}
console.log(
  `check:fixtures OK (${terms.length} private term(s) loaded)` +
    (terms.length === 0 ? ' — note: no .private-terms.txt found' : '')
);
