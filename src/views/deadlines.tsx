import { CalendarClockIcon } from 'lucide-react';

import { PageHeader } from '@/components/app/PageHeader';
import { ViewEmpty } from '@/components/app/ViewStates';

export function DeadlinesView() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Deadlines"
        description="Every upcoming date with countdowns and change history."
      />
      <ViewEmpty
        icon={CalendarClockIcon}
        title="No deadlines tracked yet"
        description="Deadline countdowns and date-change history appear here after the first successful sync."
        badge="Data arrives with sync (M3)"
      />
    </div>
  );
}
