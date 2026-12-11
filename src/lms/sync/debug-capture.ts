/**
 * In-memory store of failing LMS pages for "Export debug capture" (plan M3).
 * The content script keeps the RAW HTML of pages that failed to parse during
 * the last run; the export path sanitizes on demand with
 * core/sync/sanitize (never ships or logs the raw page). Lives only in this
 * tab's memory — cleared when the extension re-injects or a new run starts.
 */
import { prepareDebugExport, type ExportResult } from '@/core/sync/sanitize';
import type { SyncStep } from '@/core/sync/status';

interface CapturedPage {
  courseCode: string;
  kind: SyncStep;
  url: string;
  at: string;
  html: string;
}

const MAX_PAGES = 6;
const MAX_HTML_CHARS = 1_500_000;

const captures = new Map<string, CapturedPage>();

function keyOf(courseCode: string, kind: SyncStep): string {
  return `${courseCode}|${kind}`;
}

export function recordFailedPage(page: Omit<CapturedPage, 'at'>): void {
  if (captures.size >= MAX_PAGES) {
    const oldest = captures.keys().next().value;
    if (oldest) captures.delete(oldest);
  }
  captures.set(keyOf(page.courseCode, page.kind), {
    ...page,
    html: page.html.slice(0, MAX_HTML_CHARS),
    at: new Date().toISOString(),
  });
}

export function clearCaptures(): void {
  captures.clear();
}

export function hasCapture(courseCode: string): boolean {
  for (const key of captures.keys()) {
    if (key.startsWith(`${courseCode}|`)) return true;
  }
  return false;
}

/**
 * Sanitized debug capture for one course (its first captured failure), ready
 * to download. Never returns raw HTML: the sanitize step runs here.
 */
export function exportDebugCapture(courseCode: string): ExportResult | { error: string } {
  for (const [key, page] of captures) {
    if (!key.startsWith(`${courseCode}|`)) continue;
    const result = prepareDebugExport(page.html);
    const header =
      `<!-- VU LMS Plus debug capture\n` +
      ` course: ${courseCode}\n page: ${page.kind}\n url: ${page.url}\n` +
      ` capturedAt: ${page.at}\n` +
      ` removed: ${result.report.hiddenFields} hidden-field value(s), ` +
      `${result.report.nameHeaders} name+ID header(s), ${result.report.ids} ID(s), ` +
      `${result.report.emails} email(s), ${result.report.scripts} script(s)\n` +
      `-->\n`;
    return { ...result, html: header + result.html };
  }
  return { error: `No failed page captured for ${courseCode}. Run a sync in this tab first.` };
}
