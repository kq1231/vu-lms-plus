import { ArchiveIcon } from 'lucide-react';

import { PageHeader } from '@/components/app/PageHeader';
import { ViewEmpty, ViewLoading } from '@/components/app/ViewStates';
import { ItemCard } from '@/components/items/ItemCard';
import { FilterChips, WITHOUT_OPEN } from '@/components/items/FilterChips';
import { filterItems } from '@/core/categorize/filters';
import { archivedItems } from '@/core/categorize/archive';
import { useDashboardData } from '@/hooks/useDashboardData';
import { useItemFilters } from '@/hooks/useItemFilters';

/** Submitted and closed items, newest first. */
export function ArchiveView() {
  const data = useDashboardData();
  const filters = useItemFilters('archive');
  if (!data) return <ViewLoading label="Loading archive" />;
  const archived = filterItems(archivedItems(data.items, new Date()), filters, new Date());
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Archive" description="Submitted and closed items, newest first." />
      <FilterChips page="archive" items={data.items} courses={data.courses} outcomes={WITHOUT_OPEN} />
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
