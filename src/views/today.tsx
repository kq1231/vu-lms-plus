import { SunIcon } from 'lucide-react';

import { PageHeader } from '@/components/app/PageHeader';
import { ViewEmpty, ViewLoading } from '@/components/app/ViewStates';
import { ItemCard, isUrgent } from '@/components/items/ItemCard';
import { SyncBar } from '@/components/sync/SyncBar';
import { activeItems, archivedItems } from '@/core/categorize/archive';
import { groupByBucket } from '@/core/categorize/buckets';
import type { Course, Item } from '@/core/schemas';
import { useDashboardData } from '@/hooks/useDashboardData';

interface SectionProps {
  title: string;
  items: Item[];
  byCode: Map<string, Course>;
  /** Red heading: the section the student must look at first. */
  urgent?: boolean;
}

function Section({ title, items, byCode, urgent = false }: SectionProps) {
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-2" aria-label={title}>
      <h3 className={urgent ? 'text-destructive text-sm font-semibold' : 'text-muted-foreground text-sm font-medium'}>
        {title}
        <span className="ml-2 tabular-nums">{items.length}</span>
      </h3>
      {items.map((item) => (
        <ItemCard key={item.id} item={item} course={byCode.get(item.courseCode)} />
      ))}
    </section>
  );
}

/** Today: what is due within 24 hours comes first and in red, then today and tomorrow. */
export function TodayView() {
  const data = useDashboardData();
  if (!data) return <ViewLoading label="Loading today" />;
  const { byCode } = data;
  const now = new Date();
  // Todo items that are still open (submitted/closed ones live in the Archive).
  const open = activeItems(data.items, now).filter((item) => item.status === 'todo');
  const groups = groupByBucket(open, now);
  const urgent = open.filter((item) => isUrgent(item, now));
  const notUrgent = (items: Item[]) => items.filter((item) => !isUrgent(item, now));
  // A closed item that is not archived yet must not vanish silently.
  const archivedIds = new Set(archivedItems(data.items, now).map((item) => item.id));
  const recentlyClosed = data.items
    .filter((item) => item.status === 'closed' && !archivedIds.has(item.id))
    .sort((a, b) => b.dueDate.localeCompare(a.dueDate));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Today" description="Open quizzes, assignments and GDBs, most urgent first." />
      <SyncBar />
      {recentlyClosed.length > 0 ? (
        <Section title="Closed recently (not archived yet)" items={recentlyClosed} byCode={byCode} />
      ) : null}
      {open.length === 0 ? (
        <ViewEmpty
          icon={SunIcon}
          title="Nothing open right now"
          description={
            data.items.length === 0
              ? 'Run a sync to bring in your courses from the LMS.'
              : 'Everything is submitted or closed. New items appear after the next sync.'
          }
        />
      ) : (
        <>
          <Section title="Due within 24 hours" items={urgent} byCode={byCode} urgent />
          <Section title="Today" items={notUrgent(groups.today)} byCode={byCode} />
          <Section title="Tomorrow" items={notUrgent(groups.tomorrow)} byCode={byCode} />
        </>
      )}
    </div>
  );
}
