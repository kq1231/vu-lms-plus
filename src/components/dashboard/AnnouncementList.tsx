/**
 * Announcement list for the Dashboard: the AI-rated important ones from the
 * last two weeks, as compact rows (title + summary).
 */
import { MegaphoneIcon } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatPosted } from '@/components/items/ItemCard';
import type { Announcement } from '@/core/schemas';

/** Announcements older than this are no longer "news" for the dashboard. */
export const IMPORTANT_DAYS = 14;
const IMPORTANT_MAX = 5;

/** Recent announcements the AI rated "high": deadlines, date changes, exams, required actions. */
export function importantAnnouncements(announcements: Announcement[], now: Date): Announcement[] {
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

export function AnnouncementList({ announcements, waiting }: { announcements: Announcement[]; waiting: number }) {
  return (
    <Card className="gap-3">
      <CardHeader className="pb-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <MegaphoneIcon className="size-4" aria-hidden />
          Important announcements
          <span className="text-muted-foreground text-sm font-normal tabular-nums">{announcements.length}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {announcements.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {waiting > 0
              ? `${waiting} announcement${waiting === 1 ? ' is' : 's are'} waiting for AI processing — important ones show up here once processed.`
              : `No announcement in the last ${IMPORTANT_DAYS / 2} days was marked important.`}
          </p>
        ) : (
          announcements.map((announcement) => (
            <div key={announcement.id} className="flex flex-col gap-1 rounded-md border p-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="secondary">{announcement.courseCode}</Badge>
                <Badge variant="destructive">Important</Badge>
                <span className="text-muted-foreground text-xs">{formatPosted(announcement.postedDate)}</span>
              </div>
              <p className="text-sm font-medium break-words">{announcement.title}</p>
              {announcement.summary ? (
                <p className="text-muted-foreground text-sm break-words">{announcement.summary}</p>
              ) : null}
            </div>
          ))
        )}
        <Button variant="ghost" size="sm" className="self-start" asChild>
          <Link to="/inbox">
            Open the Inbox
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
