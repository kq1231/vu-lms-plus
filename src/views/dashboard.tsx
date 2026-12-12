import type { CSSProperties } from 'react';
import { useEffect, useState } from 'react';
import { AlertTriangleIcon, CalendarClockIcon, FileQuestionIcon, FlaskConicalIcon, InboxIcon, LayoutDashboardIcon, MessagesSquareIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { AnnouncementList, importantAnnouncements } from '@/components/dashboard/AnnouncementList';
import { TypeBox } from '@/components/dashboard/TypeBox';
import { PageHeader } from '@/components/app/PageHeader';
import { ViewEmpty, ViewLoading } from '@/components/app/ViewStates';
import { FilterChips } from '@/components/items/FilterChips';
import { ItemRow } from '@/components/items/ItemRow';
import { isUrgent } from '@/components/items/ItemCard';
import { SyncBar } from '@/components/sync/SyncBar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { activeItems, archivedItems } from '@/core/categorize/archive';
import { filterItems, outcomeOf } from '@/core/categorize/filters';
import { groupByBucket } from '@/core/categorize/buckets';
import type { ItemType } from '@/core/schemas';
import { useAiRun } from '@/hooks/useAiRun';
import { useDashboardData } from '@/hooks/useDashboardData';
import { useItemFilters } from '@/hooks/useItemFilters';
import { useLiveQuery } from '@/data/useLiveQuery';
import { listAnnouncements } from '@/data/repos';
import { cn } from '@/lib/utils';

const UPCOMING_MAX = 5;

/** Height of the three type boxes; the Coming up panel stretches to end level with them. */
const BOX_HEIGHT = 'h-96';

/**
 * An element's top and bottom edges (page coordinates), kept up to date as it
 * moves or resizes. The element is held in state because it is absent while
 * the page is still loading.
 */
function useEdges<T extends HTMLElement>() {
  const [element, setElement] = useState<T | null>(null);
  const [edges, setEdges] = useState<{ top: number; bottom: number } | undefined>(undefined);
  useEffect(() => {
    if (!element) return;
    const update = () => {
      const rect = element.getBoundingClientRect();
      setEdges({ top: rect.top + window.scrollY, bottom: rect.bottom + window.scrollY });
    };
    update();
    // Also watch the page: a box can move (a panel above it grows) without changing its own size.
    const observer = new ResizeObserver(update);
    observer.observe(element);
    observer.observe(document.body);
    return () => observer.disconnect();
  }, [element]);
  return [setElement, edges] as const;
}

/**
 * A stacked panel. With `style` fixing its height, the content scrolls inside
 * it (shadcn ScrollArea) instead of growing the card.
 */
function Panel({ icon: Icon, title, count, children, action, style }: {
  icon: typeof InboxIcon;
  title: string;
  count?: number;
  children: React.ReactNode;
  action?: React.ReactNode;
  style?: CSSProperties;
}) {
  const list = <div className="flex flex-col gap-2">{children}</div>;
  return (
    <Card className={cn('gap-3', style && 'pb-0')} style={style}>
      <CardHeader className="pb-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Icon className="size-4" aria-hidden />
          {title}
          {count !== undefined ? <span className="text-muted-foreground text-sm font-normal tabular-nums">{count}</span> : null}
          {action ? <span className="ml-auto font-normal">{action}</span> : null}
        </CardTitle>
      </CardHeader>
      {style ? (
        <CardContent className="flex min-h-0 flex-1 flex-col">
          <ScrollArea className="min-h-0 flex-1">
            {/* The gap below the list scrolls with it, so the box has no dead strip at the bottom. */}
            <div className="pr-2 pb-6">{list}</div>
          </ScrollArea>
        </CardContent>
      ) : (
        <CardContent className="flex flex-col gap-2">{children}</CardContent>
      )}
    </Card>
  );
}

function Stat({ label, value, alert = false }: { label: string; value: number; alert?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-md border p-3">
      <span className={`text-2xl font-semibold tabular-nums ${alert && value > 0 ? 'text-destructive' : ''}`}>{value}</span>
      <span className="text-muted-foreground text-xs">{label}</span>
    </div>
  );
}

/**
 * Dashboard: two independent columns of stacked panels, so the page reads as
 * a loose collage rather than a fixed grid — what is urgent, one box each for
 * quizzes, assignments and GDBs, the important announcements, what is next.
 * The filter chips narrow every item list on the page.
 */
export function DashboardView() {
  const data = useDashboardData();
  const announcements = useLiveQuery(listAnnouncements);
  const filters = useItemFilters('dashboard');
  const ai = useAiRun();
  const navigate = useNavigate();
  const [gdbRef, gdbEdges] = useEdges<HTMLDivElement>();
  const [comingUpRef, comingUpEdges] = useEdges<HTMLDivElement>();
  // Coming up ends level with the GDB box: as tall as the distance from its own top to that bottom.
  const comingUpHeight = gdbEdges && comingUpEdges ? gdbEdges.bottom - comingUpEdges.top : undefined;
  if (!data || !announcements) return <ViewLoading label="Loading dashboard" />;
  const { byCode } = data;
  const now = new Date();

  // Everything not archived, narrowed by the chips; "open" below means still to do.
  const items = filterItems(activeItems(data.items, now), filters, now);
  const todo = items.filter((item) => item.status === 'todo');
  const urgent = todo.filter((item) => isUrgent(item, now));
  const groups = groupByBucket(todo, now);
  const upcoming = [...groups.tomorrow, ...groups.this_week, ...groups.later].slice(0, UPCOMING_MAX);
  const ofKind = (type: ItemType) => items.filter((item) => item.type === type);
  const count = (outcome: 'open' | 'missed' | 'submitted') => items.filter((item) => outcomeOf(item, now) === outcome).length;

  const important = importantAnnouncements(announcements, now);
  const waiting = announcements.filter((a) => a.state === 'new').length;
  const aiFailed = announcements.filter((a) => a.state === 'failed').length;
  // A closed item that is not archived yet must not vanish silently.
  const archivedIds = new Set(archivedItems(data.items, now).map((item) => item.id));
  const recentlyClosed = items
    .filter((item) => item.status === 'closed' && !archivedIds.has(item.id))
    .sort((a, b) => b.dueDate.localeCompare(a.dueDate))
    .slice(0, 3);

  const empty = data.items.length === 0 && announcements.length === 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Dashboard"
        description="What needs your attention first. The chips below narrow every list on this page."
      />
      <SyncBar />

      {aiFailed > 0 && !ai.running ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 p-3">
          <p className="text-destructive flex items-center gap-2 text-sm">
            <AlertTriangleIcon className="size-4" aria-hidden />
            {aiFailed} announcement{aiFailed === 1 ? ' could' : 's could'} not be summarised by AI.
          </p>
          <Button size="sm" variant="outline" onClick={() => navigate('/inbox')}>
            <InboxIcon data-icon="inline-start" />
            See why
          </Button>
        </div>
      ) : null}

      <FilterChips page="dashboard" items={data.items} courses={data.courses} rows={['course']} />

      {empty ? (
        <ViewEmpty
          icon={LayoutDashboardIcon}
          title="Nothing here yet"
          description="Run a sync to bring in your courses from the LMS."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="flex flex-col gap-4 lg:col-span-7">
            {/* No height tricks: each box is as tall as its rows. */}
            {urgent.length > 0 ? (
              <Panel
                icon={AlertTriangleIcon}
                title="Urgent — due within 24 hours or overdue"
                count={urgent.length}
                action={
                  <Button variant="ghost" size="xs" asChild>
                    <a href="#/deadlines">All deadlines</a>
                  </Button>
                }
              >
                {urgent.map((item) => (
                  <ItemRow key={item.id} item={item} course={byCode.get(item.courseCode)} />
                ))}
              </Panel>
            ) : null}

            {/* Three boxes, deliberately not the same width: a loose collage, not a fixed grid.
                Every box is the same fixed height and scrolls when its list is longer. */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className={BOX_HEIGHT}>
                <TypeBox icon={FlaskConicalIcon} title="Quizzes" items={ofKind('quiz')} byCode={byCode} />
              </div>
              <div className={BOX_HEIGHT}>
                <TypeBox icon={FileQuestionIcon} title="Assignments" items={ofKind('assignment')} byCode={byCode} />
              </div>
              <div ref={gdbRef} className={cn('sm:col-span-2', BOX_HEIGHT)}>
                <TypeBox icon={MessagesSquareIcon} title="GDBs" items={ofKind('gdb')} byCode={byCode} />
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-4 lg:col-span-5">
            <Card className="gap-3">
              <CardHeader className="pb-0">
                <CardTitle className="text-base">At a glance</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-2">
                <Stat label="due within 24 h" value={urgent.length} alert />
                <Stat label="open" value={count('open')} />
                <Stat label="missed" value={count('missed')} alert />
                <Stat label="submitted" value={count('submitted')} />
              </CardContent>
            </Card>

            <AnnouncementList announcements={important} waiting={waiting} />

            <div ref={comingUpRef}>
            <Panel
              icon={CalendarClockIcon}
              title="Coming up"
              count={todo.length - urgent.length}
              style={comingUpHeight && comingUpHeight > 0 ? { height: comingUpHeight } : undefined}
            >
              {upcoming.length === 0 ? (
                <p className="text-muted-foreground text-sm">Nothing else is coming up.</p>
              ) : (
                upcoming.map((item) => (
                  <ItemRow key={item.id} item={item} course={byCode.get(item.courseCode)} date="start" />
                ))
              )}
            </Panel>
            </div>

            {recentlyClosed.length > 0 ? (
              <Panel icon={CalendarClockIcon} title="Closed recently" count={recentlyClosed.length}>
                {recentlyClosed.map((item) => (
                  <ItemRow key={item.id} item={item} course={byCode.get(item.courseCode)} />
                ))}
              </Panel>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
