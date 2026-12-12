/**
 * Sync card (M3 d) on the Courses page: the shared sync control on top of the
 * per-course results of the last run, with a per-failed-course debug-capture
 * download (spinner while it downloads, result reported as a toast).
 * Pure shadcn + Lucide; it talks to the background only (useSyncStatus).
 */
import { CircleAlertIcon, DownloadIcon, XCircleIcon, CheckCircle2Icon } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { SyncControls } from '@/components/sync/SyncControls';
import type { CourseRunSummary } from '@/core/sync/status';
import { useDebugCaptureBusy, useSyncActions, useSyncStatus } from '@/hooks/useSyncStatus';

function CourseLine({ course, onExport, exporting }: {
  course: CourseRunSummary;
  onExport: (courseCode: string) => void;
  exporting: boolean;
}) {
  const pages = course.pages;
  return (
    <div className="flex flex-col gap-1 py-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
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
          {!course.ok ? (
            <Button variant="ghost" size="sm" onClick={() => onExport(course.courseCode)} disabled={exporting}>
              <DownloadIcon data-icon="inline-start" className={exporting ? 'animate-pulse' : undefined} />
              {exporting ? 'Capturing…' : 'Debug capture'}
            </Button>
          ) : null}
        </span>
      </div>
      {/* Every page the run read, so a failure names the exact page. */}
      {pages.length > 0 ? (
        <p className="text-muted-foreground text-xs">
          {pages
            .map((page) => `${page.kind}: ${page.outcome}${page.itemCount !== undefined ? ` (${page.itemCount})` : ''}`)
            .join(' · ')}
        </p>
      ) : null}
      {course.error ? <p className="text-destructive text-xs">{course.error}</p> : null}
    </div>
  );
}

export function SyncCard() {
  const { state } = useSyncStatus();
  const actions = useSyncActions();
  const exportingCourse = useDebugCaptureBusy();

  const courses = state.status === 'idle' ? [] : state.courses;
  const failed = courses.filter((c) => !c.ok);

  return (
    <Card>
      <CardHeader>
        <CardTitle>LMS sync</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <SyncControls size="default" />
        {courses.length > 0 ? (
          <div>
            <Separator className="mb-1" />
            {courses.map((course) => (
              <CourseLine
                key={course.courseCode}
                course={course}
                exporting={exportingCourse === course.courseCode}
                onExport={(code) => void actions.exportDebugCapture(code)}
              />
            ))}
            {failed.length > 0 ? (
              <p className="text-muted-foreground mt-1 flex items-center gap-1.5 text-xs">
                <CircleAlertIcon className="size-3.5" aria-hidden />
                {failed.length} course{failed.length === 1 ? '' : 's'} had a problem; their data was left untouched.
                Use “Debug capture” to download a sanitized copy of a broken page.
              </p>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
