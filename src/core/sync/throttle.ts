/**
 * Auto-sync throttle (plan §5 / M3 c): sync optionally when Home is opened,
 * at most once every few hours. Implemented with storage timestamps only —
 * no alarms permission, no timers (see DECISIONS.md).
 */

/** Minutes -> milliseconds. */
const MS_PER_MINUTE = 60_000;

/**
 * May an AUTOMATIC sync start now? `intervalMinutes <= 0` disables auto-sync
 * entirely; a never-synced (or unparsable) timestamp always allows it. Manual
 * syncs never consult this.
 */
export function canAutoSyncNow(
  lastFinishedAt: string | null,
  now: Date,
  intervalMinutes: number,
): boolean {
  if (!Number.isFinite(intervalMinutes) || intervalMinutes <= 0) return false;
  if (!lastFinishedAt) return true;
  const last = Date.parse(lastFinishedAt);
  if (Number.isNaN(last)) return true;
  return now.getTime() - last >= intervalMinutes * MS_PER_MINUTE;
}

/** Next timestamp an automatic sync becomes allowed (null when disabled). */
export function nextAutoSyncAt(
  lastFinishedAt: string | null,
  intervalMinutes: number,
): Date | null {
  if (!Number.isFinite(intervalMinutes) || intervalMinutes <= 0) return null;
  if (!lastFinishedAt) return null;
  const last = Date.parse(lastFinishedAt);
  if (Number.isNaN(last)) return null;
  return new Date(last + intervalMinutes * MS_PER_MINUTE);
}
