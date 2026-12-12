import { CircleAlertIcon, DownloadIcon, ExternalLinkIcon, SparklesIcon, TerminalIcon } from 'lucide-react';

import { PageHeader } from '@/components/app/PageHeader';
import { ViewEmpty, ViewLoading } from '@/components/app/ViewStates';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatPosted } from '@/components/items/ItemCard';
import { FilterChips } from '@/components/items/FilterChips';
import type { Announcement, Importance } from '@/core/schemas';
import { useDashboardData } from '@/hooks/useDashboardData';
import { openLmsPage } from '@/hooks/useOpenInLms';
import { setAiLiveOpen, useAiActions, useAiRun } from '@/hooks/useAiRun';
import { useItemFilters } from '@/hooks/useItemFilters';
import { useLiveQuery } from '@/data/useLiveQuery';
import { listAnnouncements } from '@/data/repos';

const IMPORTANCE_BADGE: Record<Importance, 'destructive' | 'secondary' | 'outline'> = {
  high: 'destructive',
  normal: 'secondary',
  low: 'outline',
};

/** New announcements first, then the newest. */
function sortAnnouncements(list: Announcement[]): Announcement[] {
  const rank = (a: Announcement) => (a.state === 'new' ? 0 : a.state === 'failed' ? 1 : 2);
  return list.slice().sort((a, b) => rank(a) - rank(b) || b.postedDate.localeCompare(a.postedDate));
}

/** What became of the last run, in one line (the run is shared state, so it survives leaving the page). */
function runSummary(state: ReturnType<typeof useAiRun>['state']): string | null {
  if (!state) return null;
  if (state.status === 'running') return '';
  const counts = `${state.processed} processed, ${state.failed} not saved.`;
  return state.status === 'done' ? counts : `${counts} ${state.error ?? ''}`;
}

export function InboxView() {
  const data = useDashboardData();
  const announcements = useLiveQuery(listAnnouncements);
  const run = useAiRun();
  const filters = useItemFilters('inbox');
  const actions = useAiActions();
  if (!data || !announcements) return <ViewLoading label="Loading inbox" />;

  const list = sortAnnouncements(
    announcements.filter((a) => filters.courses.length === 0 || filters.courses.includes(a.courseCode)),
  );
  const newCount = list.filter((a) => a.state === 'new' || a.state === 'failed').length;
  const failedCount = list.filter((a) => a.state === 'failed').length;
  const summary = runSummary(run.state);
  const buttonLabel = run.running && run.state
    ? `Processing ${run.state.processed} of ${run.state.total}…`
    : `Process with AI${newCount > 0 ? ` (${newCount})` : ''}`;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Inbox" description="Announcements from all your courses, newest first.">
        <Button size="sm" variant="outline" onClick={() => void actions.downloadLog()}>
          <DownloadIcon data-icon="inline-start" />
          Log
        </Button>
        <Button size="sm" variant="outline" onClick={() => setAiLiveOpen(true)}>
          <TerminalIcon data-icon="inline-start" />
          Activity
        </Button>
        <Button size="sm" onClick={() => void actions.start()} disabled={run.running || newCount === 0}>
          <SparklesIcon data-icon="inline-start" className={run.running ? 'animate-pulse' : undefined} />
          {buttonLabel}
        </Button>
      </PageHeader>
      <p className="text-muted-foreground text-xs">
        Only when you click: the text of {newCount > 0 ? newCount : 'the new'} announcement{newCount === 1 ? '' : 's'} is sent to the AI provider you set in Settings.
      </p>
      {run.state?.status === 'error' ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>Last AI run stopped</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-2">
            <span>{summary}</span>
            <Button size="sm" variant="outline" onClick={() => setAiLiveOpen(true)}>
              <TerminalIcon data-icon="inline-start" />
              Show activity
            </Button>
          </AlertDescription>
        </Alert>
      ) : summary ? (
        <p className="text-muted-foreground text-sm" role="status">
          Last AI run: {summary}
        </p>
      ) : null}

      <FilterChips page="inbox" rows={['course']} courses={data.courses} />
      {list.length === 0 ? (
        <ViewEmpty
          icon={CircleAlertIcon}
          title="No announcements yet"
          description="Announcements are fetched for every course during a sync."
        />
      ) : (
        <Accordion type="multiple" className="w-full">
          {list.map((announcement) => {
            const links = announcement.links ?? [];
            const importance = announcement.importance;
            const failed = announcement.state === 'failed';
            return (
              <AccordionItem key={announcement.id} value={announcement.id}>
                <AccordionTrigger className="items-start gap-2 text-left">
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary">{announcement.courseCode}</Badge>
                      {announcement.state === 'new' ? <Badge variant="outline">New</Badge> : null}
                      {failed ? <Badge variant="destructive">AI failed</Badge> : null}
                      {importance ? <Badge variant={IMPORTANCE_BADGE[importance]}> {importance}</Badge> : null}
                      <span className="text-muted-foreground text-xs">{formatPosted(announcement.postedDate)}</span>
                    </span>
                    <span className="text-sm font-medium break-words">{announcement.title}</span>
                  </span>
                </AccordionTrigger>
                <AccordionContent className="flex flex-col gap-3">
                  {/* Why it failed, on the announcement itself — and the full story in the activity window. */}
                  {failed ? (
                    <div className="text-destructive flex flex-col items-start gap-2 text-sm">
                      <span className="break-words">
                        AI failed: {announcement.aiError ?? 'no reason was recorded.'}
                      </span>
                      <span className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" onClick={() => setAiLiveOpen(true)}>
                          <TerminalIcon data-icon="inline-start" />
                          Show activity
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => void actions.downloadLog()} disabled={run.running}>
                          <DownloadIcon data-icon="inline-start" />
                          Download log{failedCount > 1 ? ` (${failedCount} failed)` : ''}
                        </Button>
                      </span>
                    </div>
                  ) : null}
                  {announcement.summary ? <p className="text-sm italic">“{announcement.summary}”</p> : null}
                  <p className="text-muted-foreground text-sm whitespace-pre-wrap break-words">{announcement.body}</p>
                  {links.length > 0 ? (
                    <div className="flex flex-col items-start gap-1">
                      {links.map((link) => (
                        <Button key={link.href} variant="link" size="sm" className="h-auto justify-start p-0" asChild>
                          <a href={link.href} target="_blank" rel="noopener noreferrer">
                            <ExternalLinkIcon data-icon="inline-start" />
                            <span className="text-left break-all">{link.text}</span>
                          </a>
                        </Button>
                      ))}
                    </div>
                  ) : null}
                  <div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void openLmsPage(announcement.courseCode, 'announcements')}
                    >
                      <ExternalLinkIcon data-icon="inline-start" />
                      Open in LMS
                    </Button>
                  </div>
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
      )}
    </div>
  );
}
