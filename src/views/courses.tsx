import { BookOpenIcon } from 'lucide-react';

import { PageHeader } from '@/components/app/PageHeader';
import { ViewEmpty } from '@/components/app/ViewStates';
import { SyncedCourses } from '@/components/sync/SyncedCourses';

export function CoursesView() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Courses" description="This semester's courses and their pacing settings." />
      <SyncedCourses
        fallback={
          <ViewEmpty
            icon={BookOpenIcon}
            title="No courses yet"
            description="Your semester's courses are imported from the LMS home page during the first sync."
            badge="Data arrives with sync"
          />
        }
      />
    </div>
  );
}
