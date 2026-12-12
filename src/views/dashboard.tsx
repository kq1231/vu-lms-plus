import { AlertTriangleIcon, ArrowRightIcon, InboxIcon, LayoutDashboardIcon, MegaphoneIcon, CalendarClockIcon } from 'lucide-react';
import { Link } from 'react-router-dom';

import { PageHeader } from '@/components/app/PageHeader';
import { ViewEmpty, ViewLoading } from '@/components/app/ViewStates';
import { ItemCard, formatPosted, isUrgent } from '@/components/items/ItemCard';
import { SyncBar } from '@/components/sync/SyncBar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { activeItems, archivedItems } from '@/core/categorize/archive';
import { groupByBucket } from '@/core/categorize/buckets';
import type { Announcement } from '@/core/schemas';
import { useAiRun } from '@/hooks/useAiRun';
import { useDashboardData } from '@/hooks/useDashboardData';
import { useLiveQuery } from '@/data/useLiveQuery';
import { listAnnouncements } from '@/data/repos';

/** Announcements older than this are no longer "news" for the dashboard. */
const IMPORTANT_DAYS = 14;
const IMPORTANT_MAX = 5;
const UPCOMING_MAX = 6;

function SectionHeading({ icon: Icon, title, count, urgent = false, to }: {
  icon: typeof InboxIcon;
  title: string;
  count?: number;
  urgent?: boolean;
  to?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3
        className={
          urgent
            ? 'text-destructive flex items-center gap-2 text-sm font-semibold'
            : 'text-muted-foreground flex items-center gap-2 text-sm font-medium'
        }
      >
        <Icon className="size-4" aria-hidden />
        {title}
        {count !== undefined ? <span className="tabular-nums">{count}</span> : null}
      </h3>
      {to ? (
        <Button variant="ghost" size="sm" asChild>
          <Link to={to}>
            See all
            <ArrowRightIcon data-icon="inline-end" />
          </Link>
        </Button>
      ) : null}
    </div>
  );
}

/** Recent announcements the AI rated "high": deadlines, date changes, exams, required actions. */
function importantAnnouncements(announcements: Announcement[], now: Date): Announcement[] {
  const cutoff = now.getTime() - IMPORTANT_DAYS * 24 * 60 * 60 * 1000;
  return announcements
    .filter((a) => a.importance === 'high')
    .filter((a) => {
      const posted = new Date(a.postedDate).getTime();
      return !Number.isFinite(posted) || posted >= cutoff;
    })
    .sort((a, b) => b.postedDate.localeCompare(a.postedDate))
    .slice(0, IMPORTANT_MAX);
}

function AnnouncementRow({ announcement }: { announcement: Announcement }) {
  return (
    <Card className="py-3">
      <CardContent className="flex flex-col gap-1.5 px-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{announcement.courseCode}</Badge>
          <Badge variant="destructive">Important</Badge>
          <span className="text-muted-foreground text-xs">{formatPosted(announcement.postedDate)}</span>
        </div>
        <p className="text-sm font-medium break-words">{announcement.title}</p>
        {announcement.summary ? <p className="text-muted-foreground text-sm break-words">{announcement.summary}</p> : null}
      </CardContent>
    </Card>
  );
}

/**
 * Dashboard: one page that says what needs attention first — work due within
 * 24 hours (or overdue), the announcements marked important, what is coming
 * next — instead of a plain "today" list.
 */
export function DashboardView() {
  const data = useDashboardData();
  const announcements = useLiveQuery(listAnnouncements);
  const ai = useAiRun();
  if (!data || !announcements) return <ViewLoading label="Loading dashboard" />;
  const { byCode } = data;
  const now = new Date();
  // Todo items that are still open (submitted/closed ones live in the Archive).
  const open = activeItems(data.items, now).filter((item) => item.status === 'todo');
  const groups = groupByBucket(open, now);
  const urgent = open.filter((item) => isUrgent(item, now));
  const upcoming = [...groups.tomorrow, ...groups.this_week, ...groups.later].slice(0, UPCOMING_MAX);
  const important = importantAnnouncements(announcements, now);
  const unprocessed = announcements.filter((a) => a.state === 'new').length;
  const aiFailed = announcements.filter((a) => a.state === 'failed').length;
  // A closed item that is not archived yet must not vanish silently.
  const archivedIds = new Set(archivedItems(data.items, now).map((item) => item.id));
  const recentlyClosed = data.items
    .filter((item) => item.status === 'closed' && !archivedIds.has(item.id))
    .sort((a, b) => b.dueDate.localeCompare(a.dueDate));

  const nothingToShow =
    urgent.length === 0 && upcoming.length === 0 && important.length === 0 && recentlyClosed.length === 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Dashboard"
        description="What needs your attention first: urgent work, important announcements, what comes next."
      />
      <SyncBar />

      {aiFailed > 0 && !ai.running ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 p-3">
          <p className="text-destructive flex items-center gap-2 text-sm">
            <AlertTriangleIcon className="size-4" aria-hidden />
            {aiFailed} announcement{aiFailed === 1 ? ' could' : 's could'} not be summarised by AI.
          </p>
          <Button size="sm" variant="outline" asChild>
            <Link to="/inbox">
              <InboxIcon data-icon="inline-start" />
              See why
            </Link>
          </Button>
        </div>
      ) : null}

      {urgent.length > 0 ? (
        <section className="flex flex-col gap-2" aria-label="Urgent">
          <SectionHeading icon={AlertTriangleIcon} title="Urgent — due within 24 hours or overdue" count={urgent.length} urgent to="/deadlines" />
          {urgent.map((item) => (
            <ItemCard key={item.id} item={item} course={byCode.get(item.courseCode)} />
          ))}
        </section>
      ) : null}

      <section className="flex flex-col gap-2" aria-label="Important announcements">
        <SectionHeading icon={MegaphoneIcon} title="Important announcements" count={important.length || undefined} to="/inbox" />
        {important.length > 0 ? (
          important.map((announcement) => <AnnouncementRow key={announcement.id} announcement={announcement} />)
        ) : (
          <p className="text-muted-foreground text-sm">
            {unprocessed > 0
              ? `${unprocessed} announcement${unprocessed === 1 ? ' is' : 's are'} waiting for AI processing — important ones show up here once processed.`
              : 'No announcement in the last two weeks was marked important.'}
          </p>
        )}
      </section>

      {upcoming.length > 0 ? (
        <section className="flex flex-col gap-2" aria-label="Coming up">
          <SectionHeading icon={CalendarClockIcon} title="Coming up" count={open.length - urgent.length} to="/deadlines" />
          {upcoming.map((item) => (
            <ItemCard key={item.id} item={item} course={byCode.get(item.courseCode)} />
          ))}
          {open.length - urgent.length > upcoming.length ? (
            <p className="text-muted-foreground text-xs">
              {open.length - urgent.length - upcoming.length} more on the Deadlines page.
            </p>
          ) : null}
        </section>
      ) : null}

      {recentlyClosed.length > 0 ? (
        <section className="flex flex-col gap-2" aria-label="Closed recently">
          <SectionHeading icon={CalendarClockIcon} title="Closed recently (not archived yet)" count={recentlyClosed.length} to="/archive" />
          {recentlyClosed.slice(0, 3).map((item) => (
            <ItemCard key={item.id} item={item} course={byCode.get(item.courseCode)} />
          ))}
        </section>
      ) : null}

      {nothingToShow ? (
        <ViewEmpty
          icon={LayoutDashboardIcon}
          title="Nothing needs your attention"
          description={
            data.items.length === 0
              ? 'Run a sync to bring in your courses from the LMS.'
              : 'Nothing is urgent or coming up, and no recent announcement is marked important. New items appear after the next sync.'
          }
        />
      ) : null}
    </div>
  );
}
