/**
 * Sync rules from plan §4.3, as pure functions:
 * - upsert by (course, type, normalizedTitle);
 * - dates/marks/result refreshed on every sync;
 * - date changes append to dateHistory (DATE CHANGED old -> new), no silent duplicates;
 * - a status never goes from done (submitted) back to pending (todo);
 * - assignments record firstSeen as their opening date (first time seen);
 * - pages that failed to sync never wipe existing rows (missing course stays).
 */
import {
  ItemSchema,
  itemIdFor,
  normalizeTitle,
  type Item,
} from '../schemas';
import type { ParsedItem } from '../parsers/models';
import { hashText } from '../hash';
import type { Announcement } from '../schemas';

export interface MergeReport {
  /** The full new item list: merged rows + untouched rows + new rows. */
  items: Item[];
  /** DATE CHANGED entries appended this run. */
  dateChanges: Array<{ id: string; title: string; from: string; to: string }>;
  /** Status downgrades that were blocked (done -> pending). */
  blockedDowngrades: Array<{ id: string; title: string; kept: Item['status']; incoming: Item['status'] }>;
  /** Newly created items. */
  added: string[];
  /** Incoming rows dropped because another row has the same key. */
  duplicates: string[];
}

export function itemKey(courseCode: string, type: string, normalizedTitle: string): string {
  return `${courseCode}|${type}|${normalizedTitle}`;
}

/**
 * Merge parsed LMS rows into the existing items. Never mutates inputs and
 * never drops rows that are absent from `incoming` (a course whose page did
 * not sync keeps its old items).
 */
export function mergeParsedItems(
  existing: Item[],
  incoming: ParsedItem[],
  now: Date,
): MergeReport {
  const report: MergeReport = {
    items: [],
    dateChanges: [],
    blockedDowngrades: [],
    added: [],
    duplicates: [],
  };
  const nowIso = now.toISOString();
  const byKey = new Map<string, Item>();
  for (const item of existing) {
    const key = itemKey(item.courseCode, item.type, item.normalizedTitle);
    if (!byKey.has(key)) byKey.set(key, item);
  }

  // Keep every existing row; merged copies replace their originals below.
  const merged = new Map(byKey);

  const seen = new Set<string>();
  for (const row of incoming) {
    const normalizedTitle = row.normalizedTitle || normalizeTitle(row.title);
    const key = itemKey(row.courseCode, row.type, normalizedTitle);
    if (seen.has(key)) {
      report.duplicates.push(`${row.courseCode} ${row.type} "${row.title}"`);
      continue;
    }
    seen.add(key);

    const current = merged.get(key);
    if (!current) {
      const item: Item = ItemSchema.parse({
        id: itemIdFor(row.courseCode, row.type, normalizedTitle),
        courseCode: row.courseCode,
        type: row.type,
        title: row.title,
        normalizedTitle,
        startDate: row.startDate,
        dueDate: row.dueDate,
        marks: row.marks,
        result: row.result,
        status: row.status,
        source: 'lms',
        dateHistory: [],
        // Assignments have no start date: first sync is the opening date.
        firstSeen: nowIso,
        lastSeen: nowIso,
      });
      merged.set(key, item);
      report.added.push(item.id);
      continue;
    }

    const next: Item = {
      ...current,
      startDate: row.startDate ?? current.startDate,
      // Dates, marks and result are refreshed on every sync (§4.3).
      dueDate: row.dueDate,
      marks: row.marks ?? current.marks,
      result: row.result ?? current.result,
      lastSeen: nowIso,
    };

    if (row.dueDate !== current.dueDate) {
      const last = current.dateHistory[current.dateHistory.length - 1];
      // No silent duplicates: an identical flip-back chain still records each
      // move, but a no-op or already-recorded change does not.
      const alreadyRecorded =
        last && last.from === current.dueDate && last.to === row.dueDate;
      if (!alreadyRecorded) {
        next.dateHistory = [
          ...current.dateHistory,
          { from: current.dueDate, to: row.dueDate, changedAt: nowIso },
        ];
        report.dateChanges.push({
          id: current.id,
          title: current.title,
          from: current.dueDate,
          to: row.dueDate,
        });
      }
    }

    // A status never goes from done back to pending.
    if (current.status === 'submitted' && row.status === 'todo') {
      next.status = 'submitted';
      report.blockedDowngrades.push({
        id: current.id,
        title: current.title,
        kept: 'submitted',
        incoming: 'todo',
      });
    } else {
      next.status = row.status;
    }

    merged.set(key, next);
  }

  report.items = [...merged.values()];
  return report;
}

export interface AnnouncementMergeReport {
  announcements: Announcement[];
  added: string[];
  /** Processed announcements whose title/body changed -> reset to new. */
  changed: string[];
}

/**
 * Upsert announcements by LMS item id. The hash (title+body) decides change
 * detection: a processed announcement whose content changed goes back to
 * "new" so it is re-processed; nothing is deleted here either.
 */
export function mergeAnnouncements(
  existing: Announcement[],
  incoming: Array<{
    itemId: string;
    courseCode: string;
    title: string;
    postedDate: string;
    body?: string;
    links?: Array<{ href: string; text: string }>;
  }>,
): AnnouncementMergeReport {
  const report: AnnouncementMergeReport = { announcements: [], added: [], changed: [] };
  const merged = new Map(existing.map((a) => [a.id, a]));

  for (const row of incoming) {
    const body = row.body ?? '';
    const links = row.links ?? [];
    // Links join the hash only when present, so records from before links existed keep their hash.
    const hash = hashText(
      `${row.title}\n${body}${links.length > 0 ? `\n${JSON.stringify(links)}` : ''}`,
    );
    const current = merged.get(row.itemId);
    if (!current) {
      merged.set(row.itemId, {
        id: row.itemId,
        courseCode: row.courseCode,
        title: row.title,
        postedDate: row.postedDate,
        body,
        links,
        hash,
        state: 'new',
      });
      report.added.push(row.itemId);
      continue;
    }
    const changed = current.hash !== hash;
    merged.set(row.itemId, {
      ...current,
      title: row.title,
      postedDate: row.postedDate,
      body: body || current.body,
      links: links.length > 0 ? links : (current.links ?? []),
      hash,
      // A processed announcement with new content must be processed again:
      // the old summary, importance and error describe text that is gone.
      ...(changed
        ? {
            state: current.state === 'processed' ? ('new' as const) : current.state,
            summary: undefined,
            importance: undefined,
            processedAt: undefined,
            aiError: undefined,
          }
        : {}),
    });
    if (changed) report.changed.push(row.itemId);
  }

  report.announcements = [...merged.values()];
  return report;
}
