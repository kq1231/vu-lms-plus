/**
 * Compact sync bar for the top of the Dashboard view: the shared sync control
 * plus the number of courses that failed in the last run (details on Courses).
 */
import { CircleAlertIcon } from 'lucide-react';

import { SyncControls } from '@/components/sync/SyncControls';
import { useSyncStatus } from '@/hooks/useSyncStatus';

export function SyncBar() {
  const { state } = useSyncStatus();
  const running = state.status === 'running';
  const courses = state.status === 'idle' ? [] : state.courses;
  const failed = courses.filter((course) => !course.ok).length;

  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      <SyncControls />
      {failed > 0 && !running ? (
        <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <CircleAlertIcon className="size-3.5" aria-hidden />
          {failed} course{failed === 1 ? '' : 's'} had a problem in the last sync (details on the Courses page)
        </p>
      ) : null}
    </div>
  );
}
