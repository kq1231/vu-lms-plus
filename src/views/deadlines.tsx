import { CalendarClockIcon } from 'lucide-react';
import { useState } from 'react';

import { PageHeader } from '@/components/app/PageHeader';
import { ViewEmpty, ViewLoading } from '@/components/app/ViewStates';
import { ItemCard, TYPE_LABEL } from '@/components/items/ItemCard';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { activeItems } from '@/core/categorize/archive';
import { groupByBucket, type TimeBucket } from '@/core/categorize/buckets';
import type { Course, Item, ItemType } from '@/core/schemas';
import { useDashboardData } from '@/hooks/useDashboardData';

const BUCKETS: Array<{ key: TimeBucket; title: string }> = [
  { key: 'overdue', title: 'Overdue' },
  { key: 'today', title: 'Today' },
  { key: 'tomorrow', title: 'Tomorrow' },
  { key: 'this_week', title: 'This week' },
  { key: 'later', title: 'Later' },
];
const ALL = 'all';

/** Deadlines: everything open, grouped by time, filterable by course and type. */
export function DeadlinesView() {
  const data = useDashboardData();
  const [courseFilter, setCourseFilter] = useState(ALL);
  const [typeFilter, setTypeFilter] = useState(ALL);
  if (!data) return <ViewLoading label="Loading deadlines" />;

  const now = new Date();
  // Everything not archived, any status: a closed item stays visible until it is archived.
  const open = activeItems(data.items, now)
    .filter((item) => courseFilter === ALL || item.courseCode === courseFilter)
    .filter((item) => typeFilter === ALL || item.type === typeFilter);
  const groups = groupByBucket(open, now);
  const types = [...new Set(data.items.map((item) => item.type))];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Deadlines" description="Everything not archived, grouped by when it ends.">
        <Select value={courseFilter} onValueChange={setCourseFilter}>
          <SelectTrigger className="w-36" aria-label="Filter by course">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All courses</SelectItem>
            {data.courses.map((course: Course) => (
              <SelectItem key={course.code} value={course.code}>
                {course.code}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-36" aria-label="Filter by type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All types</SelectItem>
            {types.map((type) => (
              <SelectItem key={type} value={type}>
                {TYPE_LABEL[type as ItemType]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </PageHeader>

      {open.length === 0 ? (
        <ViewEmpty
          icon={CalendarClockIcon}
          title="Nothing open"
          description="No open items match. Sync, or change the filters."
        />
      ) : (
        BUCKETS.map(({ key, title }) =>
          groups[key].length === 0 ? null : (
            <section key={key} className="flex flex-col gap-2" aria-label={title}>
              <h3
                className={
                  key === 'overdue'
                    ? 'text-destructive text-sm font-semibold'
                    : 'text-muted-foreground text-sm font-medium'
                }
              >
                {title}
                <span className="ml-2 tabular-nums">{groups[key].length}</span>
              </h3>
              {groups[key].map((item: Item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  course={data.byCode.get(item.courseCode)}
                />
              ))}
            </section>
          ),
        )
      )}
    </div>
  );
}
