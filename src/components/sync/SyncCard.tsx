/**
 * Sync card (M3 d): the dashboard's sync surface — Sync button with live
 * progress, last-sync line, per-course results, the "Please sign in" state
 * and per-failed-course debug-capture export. Pure shadcn + Lucide; it talks
 * to the background only (useSyncStatus).
 */
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  CircleAlertIcon,
  DownloadIcon,
  LogInIcon,
  RefreshCwIcon,
  XCircleIcon,
} from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { useSyncActions, useSyncStatus } from '@/hooks/useSyncStatus';
import type { CourseRunSummary, SyncState } from '@/core/sync/status';

function formatTime(iso: string | undefined): string {
  if (!iso) return 'never';
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? 'unknown' : at.toLocaleString();
}

function lastFinishedAt(state: SyncState): string | undefined {
  return state.status === 'done' ? state.finishedAt : undefined;
}

function CourseLine({
  course,
  onExport,
}: {
  course: CourseRunSummary;
  onExport?: (courseCode: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1 py-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-medium">
          {course.ok ? (
            <CheckCircle2Icon className="size-4 text-emerald-600" aria-hidden />
          ) : (
            <XCircleIcon className="size-4 text-destructive" aria-hidden />
          )}
          {course.courseCode}
        </span>
        <span className="flex items-center gap-1.5">
          <Badge variant="secondary">{course.items} items</Badge>
          <Badge variant="secondary">{course.announcements} notices</Badge>
          {!course.ok && onExport ? (
            <Button variant="ghost" size="sm" onClick={() => onExport(course.courseCode)}>
              <DownloadIcon data-icon="inline-start" />
              Debug capture
            </Button>
          ) : null}
        </span>
      </div>
      {course.error ? <p className="text-destructive text-xs">{course.error}</p> : null}
    </div>
  );
}

export function SyncCard() {
  const status = useSyncStatus();
  const actions = useSyncActions();

  const running = status.status === 'running';
  const courses = status.status === 'idle' ? [] : status.courses;
  const failed = courses.filter((c) => !c.ok);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <RefreshCwIcon className={running ? 'size-4 animate-spin' : 'size-4'} aria-hidden />
          LMS sync
        </CardTitle>
        <CardDescription>
          {running
            ? 'Reading your LMS pages (read-only)…'
            : `Last successful sync: ${formatTime(lastFinishedAt(status))}`}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {status.status === 'signin-required' ? (
          <Alert variant="destructive">
            <LogInIcon />
            <AlertTitle>Please sign in to the LMS</AlertTitle>
            <AlertDescription className="flex flex-col gap-3">
              <span>Your session expired, so the sync stopped. Sign in, then sync again.</span>
              <div>
                <Button size="sm" onClick={() => void actions.openLms()}>
                  <LogInIcon data-icon="inline-start" />
                  Open the LMS
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        ) : null}

        {status.status === 'error' ? (
          <Alert variant="destructive">
            <AlertTriangleIcon />
            <AlertTitle>Sync failed</AlertTitle>
            <AlertDescription>{status.message}</AlertDescription>
          </Alert>
        ) : null}

        {running ? (
          <div className="flex flex-col gap-1.5" aria-live="polite">
            <Progress
              value={
                status.progress.total > 0
                  ? Math.round((status.progress.current / status.progress.total) * 100)
                  : undefined
              }
            />
            <p className="text-muted-foreground text-xs">
              Course {status.progress.current + 1} of {Math.max(status.progress.total, 1)}
              {status.progress.courseCode ? `: ${status.progress.courseCode}` : ''}
            </p>
          </div>
        ) : null}

        {courses.length > 0 ? (
          <div>
            <Separator className="mb-1" />
            {courses.map((course) => (
              <CourseLine
                key={course.courseCode}
                course={course}
                onExport={(code) => void actions.exportDebugCapture(code)}
              />
            ))}
            {failed.length > 0 ? (
              <p className="text-muted-foreground mt-1 flex items-center gap-1.5 text-xs">
                <CircleAlertIcon className="size-3.5" aria-hidden />
                {failed.length} course{failed.length === 1 ? '' : 's'} failed; their data was left
                untouched. Use “Debug capture” to download a sanitized copy of a broken page.
              </p>
            ) : null}
          </div>
        ) : null}

        <div>
          <Button onClick={() => void actions.startSync()} disabled={running}>
            <RefreshCwIcon data-icon="inline-start" />
            {running ? 'Syncing…' : 'Sync now'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
