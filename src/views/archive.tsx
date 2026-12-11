import { ArchiveIcon } from 'lucide-react';

import { PageHeader } from '@/components/app/PageHeader';
import { ViewEmpty } from '@/components/app/ViewStates';

export function ArchiveView() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Archive"
        description="Submitted and closed items, kept out of the working views."
      />
      <ViewEmpty
        icon={ArchiveIcon}
        title="Archive is empty"
        description="Closed and submitted items move here automatically after their grace period."
        badge="Fills as items close (M3/M4)"
      />
    </div>
  );
}
