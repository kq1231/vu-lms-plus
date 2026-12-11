import { ArchiveIcon } from 'lucide-react';

import { PageHeader } from '@/components/app/PageHeader';
import { ViewEmpty, ViewLoading } from '@/components/app/ViewStates';
import { ItemCard } from '@/components/items/ItemCard';
import { archivedItems } from '@/core/categorize/archive';
import { useDashboardData } from '@/hooks/useDashboardData';

/** Submitted and closed items, newest first. */
export function ArchiveView() {
  const data = useDashboardData();
  if (!data) return <ViewLoading label="Loading archive" />;
  const archived = archivedItems(data.items, new Date());
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Archive" description="Submitted and closed items, newest first." />
      {archived.length === 0 ? (
        <ViewEmpty
          icon={ArchiveIcon}
          title="Archive is empty"
          description="Submitted items move here once their due date has passed; closed ones after a few days."
        />
      ) : (
        <div className="flex flex-col gap-2">
          {archived.map((item) => (
            <ItemCard key={item.id} item={item} course={data.byCode.get(item.courseCode)} />
          ))}
        </div>
      )}
    </div>
  );
}
