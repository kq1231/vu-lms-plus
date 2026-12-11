/**
 * Compact sync control for the top of Today: Sync button with progress, the
 * last sync time, the sign-in state and a failed-course count. Talks to the
 * background only (useSyncStatus).
 */
import { CircleAlertIcon, ExternalLinkIcon, LogInIcon, RefreshCwIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useSyncActions, useSyncStatus } from '@/hooks/useSyncStatus';
import type { SyncState } from '@/core/sync/status';

function lastSyncText(state: SyncState): string {
  if (state.status === 'running') {
    const { current, total } = state.progress;
    return total > 0 ? `Syncing course ${Math.min(current + 1, total)} of ${total}…` : 'Syncing…';
  }
  if (state.status === 'done' && state.finishedAt) {
    const at = new Date(state.finishedAt);
    if (!Number.isNaN(at.getTime())) return `Last sync: ${at.toLocaleString()}`;
  }
  if (state.status === 'idle') return 'Not synced yet';
  return '';
}

export function SyncBar() {
  const status = useSyncStatus();
  const actions = useSyncActions();
  const running = status.status === 'running';
  const courses = status.status === 'idle' ? [] : status.courses;
  const failed = courses.filter((course) => !course.ok).length;

  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" onClick={() => void actions.startSync()} disabled={running}>
          <RefreshCwIcon data-icon="inline-start" className={running ? 'animate-spin' : undefined} />
          {running ? 'Syncing…' : 'Sync now'}
        </Button>
        <span className="text-muted-foreground text-sm" aria-live="polite">
          {lastSyncText(status)}
        </span>
        {failed > 0 && !running ? (
          <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <CircleAlertIcon className="size-3.5" aria-hidden />
            {failed} course{failed === 1 ? '' : 's'} failed (details on the Courses page)
          </span>
        ) : null}
      </div>
      {running && status.progress.total > 0 ? (
        <Progress value={Math.round((status.progress.current / status.progress.total) * 100)} />
      ) : null}
      {status.status === 'signin-required' ? (
        <p className="text-destructive flex flex-wrap items-center gap-2 text-sm">
          <LogInIcon className="size-4" aria-hidden />
          Your LMS session expired. Please log in, then sync again.
          <Button size="sm" variant="outline" onClick={() => void actions.openLms()}>
            <ExternalLinkIcon data-icon="inline-start" />
            Log in to the LMS
          </Button>
        </p>
      ) : null}
      {status.status === 'error' ? (
        <p className="text-destructive text-sm">Sync failed: {status.message}</p>
      ) : null}
    </div>
  );
}
