import { CalendarClockIcon } from 'lucide-react';
import { useState } from 'react';

import { PageHeader } from '@/components/app/PageHeader';
import { ViewEmpty, ViewLoading } from '@/components/app/ViewStates';
import { ItemCard, TYPE_LABEL } from '@/components/items/ItemCard';
import { FilterChips } from '@/components/items/FilterChips';
import { filterItems } from '@/core/categorize/filters';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { activeItems } from '@/core/categorize/archive';
import { groupByBucket, hasStarted, type TimeBucket } from '@/core/categorize/buckets';
import type { Course, Item, ItemType } from '@/core/schemas';
import { useDashboardData } from '@/hooks/useDashboardData';
import { useItemFilters } from '@/hooks/useItemFilters';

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
  const filters = useItemFilters('deadlines');
  if (!data) return <ViewLoading label="Loading deadlines" />;

  // The chips (shared with the Dashboard) narrow the list first; a page opened
  // from a Dashboard type box starts on that kind only.
  const chipTypes = new Set(filters.types);
  const visible = filterItems(activeItems(data.items, new Date()), filters, new Date());
  const types = [...new Set(visible.map((item) => item.type))];

  const now = new Date();
  // Everything not archived, any status: a closed item stays visible until it is archived.
  const open = visible
    .filter((item) => courseFilter === ALL || item.courseCode === courseFilter)
    .filter((item) => typeFilter === ALL || item.type === typeFilter);
  // Open now on the LMS, or its start date still has to arrive (or it has none).
  const sections = [
    { title: 'Active', items: open.filter((item) => hasStarted(item, now)) },
    { title: 'Not started yet', items: open.filter((item) => !hasStarted(item, now)) },
  ];
  const list = (items: Item[]) => {
    const byTime = groupByBucket(items, now);
    // One time group only: its heading says nothing, so the cards stand alone.
    const groups = BUCKETS.filter(({ key }) => byTime[key].length > 0);
    return groups.map(({ key, title }) => (
      <section key={key} className="flex flex-col gap-2" aria-label={title}>
        {groups.length > 1 ? (
          <h3
            className={
              key === 'overdue'
                ? 'text-destructive text-sm font-semibold'
                : 'text-muted-foreground text-sm font-medium'
            }
          >
            {title}
            <span className="ml-2 tabular-nums">{byTime[key].length}</span>
          </h3>
        ) : null}
          {byTime[key].map((item: Item) => (
            <ItemCard
              key={item.id}
              item={item}
              course={data.byCode.get(item.courseCode)}
            />
          ))}
      </section>
    ));
  };
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Deadlines" description="Everything not archived, grouped by when it ends.">
        {/* The chips below already filter by course and kind; the selects stay for quick single picks. */}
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

      <FilterChips page="deadlines" items={data.items} courses={data.courses} rows={['course', 'type']} />

      {open.length === 0 ? (
        <ViewEmpty
          icon={CalendarClockIcon}
          title="Nothing open"
          description="No items match. Sync, clear the chips, or change the filters."
        />
      ) : (
        sections.map((section) =>
          section.items.length === 0 ? null : (
            <section key={section.title} className="flex flex-col gap-3" aria-label={section.title}>
              <h2 className="flex items-center gap-2 border-b pb-1 text-sm font-semibold">
                {section.title}
                <span className="text-muted-foreground font-normal tabular-nums">{section.items.length}</span>
              </h2>
              <div className="flex flex-col gap-3">{list(section.items)}</div>
            </section>
          ),
        )
      )}
    </div>
  );
}
