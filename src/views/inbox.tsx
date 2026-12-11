import { InboxIcon } from 'lucide-react';

import { PageHeader } from '@/components/app/PageHeader';
import { ViewEmpty } from '@/components/app/ViewStates';

export function InboxView() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Inbox"
        description="New announcements waiting for a quick look or an AI summary."
      />
      <ViewEmpty
        icon={InboxIcon}
        title="Inbox is empty"
        description="Announcements will wait here until you review them, or let the AI summarize them."
        badge="Arrives with sync (M3) and AI (M6)"
      />
    </div>
  );
}
