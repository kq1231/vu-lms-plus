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

  lines.forEach((line, i) => {
    const at = `${rel}:${i + 1}`;
    if (EMAIL_RE.test(line)) findings.push(`${at}: email-like string`);
    const id = line.match(STUDENT_ID_RE);
    if (id) findings.push(`${at}: student-ID-like string "${id[0]}"`);
    if (HIDDEN_FIELD_RE.test(line) && /=\s*["']?[A-Za-z0-9+/=_-]{12,}/.test(line))
      findings.push(`${at}: long hidden-field value (__VIEWSTATE family)`);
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
