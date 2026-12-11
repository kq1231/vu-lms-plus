import { CircleAlertIcon, ExternalLinkIcon, SparklesIcon } from 'lucide-react';
import { useState } from 'react';
import { browser } from 'wxt/browser';

import { PageHeader } from '@/components/app/PageHeader';
import { ViewEmpty, ViewLoading } from '@/components/app/ViewStates';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { LLM_PROCESS, LlmProcessResponseSchema } from '@/core/llm/schema';
import { formatPosted } from '@/components/items/ItemCard';
import type { Announcement, Importance } from '@/core/schemas';
import { useDashboardData } from '@/hooks/useDashboardData';
import { openLmsPage } from '@/hooks/useOpenInLms';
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

export function InboxView() {
  const data = useDashboardData();
  const announcements = useLiveQuery(listAnnouncements);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (!data || !announcements) return <ViewLoading label="Loading inbox" />;

  const list = sortAnnouncements(announcements);
  const newCount = list.filter((a) => a.state === 'new' || a.state === 'failed').length;

  const processWithAi = async (): Promise<void> => {
    setBusy(true);
    setMessage(null);
    try {
      const response = (await browser.runtime.sendMessage({ type: LLM_PROCESS }).catch(() => undefined)) as unknown;
      const parsed = LlmProcessResponseSchema.safeParse(response);
      if (!parsed.success) setMessage('The background worker did not answer. Try again.');
      else if (parsed.data.ok) setMessage(`Processed ${parsed.data.processed} announcement${parsed.data.processed === 1 ? '' : 's'}.`);
      else setMessage(`${parsed.data.processed} processed, ${parsed.data.failed} not saved. ${parsed.data.error ?? ''}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Inbox" description="Announcements from all your courses, newest first.">
        <Button size="sm" onClick={() => void processWithAi()} disabled={busy || newCount === 0}>
          <SparklesIcon data-icon="inline-start" />
          {busy ? 'Processing…' : `Process with AI${newCount > 0 ? ` (${newCount})` : ''}`}
        </Button>
      </PageHeader>
      <p className="text-muted-foreground text-xs">
        Only when you click: the text of {newCount > 0 ? newCount : 'the new'} announcement{newCount === 1 ? '' : 's'} is sent to the AI provider you set in Settings.
      </p>
      {message ? (
        <p className="text-sm" role="status">
          {message}
        </p>
      ) : null}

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
            return (
              <AccordionItem key={announcement.id} value={announcement.id}>
                <AccordionTrigger className="items-start gap-2 text-left">
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary">{announcement.courseCode}</Badge>
                      {announcement.state === 'new' ? <Badge variant="outline">New</Badge> : null}
                      {announcement.state === 'failed' ? <Badge variant="outline">AI failed</Badge> : null}
                      {importance ? <Badge variant={IMPORTANCE_BADGE[importance]}> {importance}</Badge> : null}
                      <span className="text-muted-foreground text-xs">{formatPosted(announcement.postedDate)}</span>
                    </span>
                    <span className="text-sm font-medium break-words">{announcement.title}</span>
                  </span>
                </AccordionTrigger>
                <AccordionContent className="flex flex-col gap-3">
                  {announcement.summary ? <p className="text-sm italic">“{announcement.summary}”</p> : null}
                  <p className="text-muted-foreground text-sm whitespace-pre-wrap break-words">{announcement.body}</p>
                  {links.length > 0 ? (
                    <div className="flex flex-col items-start gap-1">
                      {links.map((link) => (
                        <Button key={link.href} variant="link" size="sm" className="h-auto justify-start p-0" asChild>
                          <a href={link.href} target="_blank" rel="noopener noreferrer">
                            <ExternalLinkIcon data-icon="inline-start" />
                            <span className="truncate">{link.text}</span>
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
