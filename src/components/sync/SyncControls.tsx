/**
 * The one sync control every page shows (dashboard, Courses, popup): Sync
 * button with live progress, the shared status line, the sign-in and error
 * states. It renders the persisted sync state only (useSyncStatus), so a run
 * looks the same wherever it was started and whichever page you are on.
 */
import { AlertTriangleIcon, ExternalLinkIcon, LogInIcon, RefreshCwIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { syncStatusText } from '@/core/sync/status';
import { useSyncActions, useSyncStatus } from '@/hooks/useSyncStatus';

function formatTime(iso: string): string {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? 'unknown' : at.toLocaleString();
}

export function SyncControls({ size = 'sm' }: { size?: 'sm' | 'default' }) {
  const { state } = useSyncStatus();
  const actions = useSyncActions();
  const running = state.status === 'running';

  const line =
    state.status === 'done'
      ? `${syncStatusText(state)} at ${formatTime(state.finishedAt)}`
      : syncStatusText(state);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <Button size={size} onClick={() => void actions.startSync()}>
          <RefreshCwIcon data-icon="inline-start" className={running ? 'animate-spin' : undefined} />
          {running ? 'Syncing…' : 'Sync now'}
        </Button>
        <span className="text-muted-foreground text-sm" aria-live="polite">
          {line}
        </span>
      </div>
      {running && state.progress.total > 0 ? (
        <Progress value={Math.round((state.progress.current / state.progress.total) * 100)} />
      ) : null}
      {state.status === 'signin-required' ? (
        <p className="text-destructive flex flex-wrap items-center gap-2 text-sm">
          <LogInIcon className="size-4" aria-hidden />
          Your LMS session expired. Please log in, then sync again.
          <Button size="sm" variant="outline" onClick={() => void actions.openLms()}>
            <ExternalLinkIcon data-icon="inline-start" />
            Log in to the LMS
          </Button>
        </p>
      ) : null}
      {state.status === 'error' ? (
        <p className="text-destructive flex items-start gap-2 text-sm">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>Sync failed: {state.message}</span>
        </p>
      ) : null}
    </div>
  );
}
