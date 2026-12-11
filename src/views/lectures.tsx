import { ListChecksIcon } from 'lucide-react';

import { PageHeader } from '@/components/app/PageHeader';
import { ViewEmpty } from '@/components/app/ViewStates';

export function LecturesView() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Lectures"
        description="Per-course lecture progress and your weekly pacing plan."
      />
      <ViewEmpty
        icon={ListChecksIcon}
        title="No lectures tracked yet"
        description="Lecture counts, watched flags and the pacing projection appear here once courses are synced."
        badge="Data arrives with sync (M3)"
      />
    </div>
  );
}
