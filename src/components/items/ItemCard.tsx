/**
 * Shared pieces of the item views: type labels, due-date formatting and the
 * one card every list (Today, Deadlines, Archive) shows per item.
 */
import { ExternalLinkIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { hasStarted, urgencyFor } from '@/core/categorize/buckets';
import { parseIsoLocal } from '@/core/dates';
import type { Course, Item, ItemType } from '@/core/schemas';
import { useOpenInLms } from '@/hooks/useOpenInLms';
import { cn } from '@/lib/utils';

export const TYPE_LABEL: Record<ItemType, string> = {
  assignment: 'Assignment',
  quiz: 'Quiz',
  gdb: 'GDB',
  exam: 'Exam',
  session: 'Session',
  lecture: 'Lecture',
  lab: 'Lab',
  notice: 'Notice',
};

/** "Fri, 12 Dec, 23:59" in local time. */
export function formatDue(isoDate: string): string {
  const date = parseIsoLocal(isoDate);
  if (!date) return 'no date';
  const day = date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  const time = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return `${day}, ${time}`;
}

export function formatPosted(isoDate: string): string {
  const date = isoDate ? parseIsoLocal(isoDate) : null;
  return date ? date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
}

/** Due within 24 h (or already overdue): shown first and in red. */
export function isUrgent(item: Item, now: Date): boolean {
  const urgency = urgencyFor(item, now);
  return urgency === 'critical' || urgency === 'within24h';
}

interface ItemCardProps {
  item: Item;
  course?: Course;
}

export function ItemCard({ item, course }: ItemCardProps) {
  const openInLms = useOpenInLms();
  const urgent = isUrgent(item, new Date());
  const lastChange = item.dateHistory.at(-1);
  // Not open on the LMS yet: say so, with the day it opens.
  const notStarted = item.status === 'todo' && !hasStarted(item, new Date());
  return (
    <Card className={cn('gap-3 py-3', urgent && 'border-destructive')}>
      <CardContent className="flex flex-col gap-2 px-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={urgent ? 'destructive' : item.status === 'todo' ? 'secondary' : 'outline'}>
            {TYPE_LABEL[item.type]}
          </Badge>
          {notStarted ? <Badge variant="outline">Opens {formatDue(item.startDate!)}</Badge> : null}
          {course ? (
            <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
              <span
                className="inline-block size-2 rounded-full"
                style={{ backgroundColor: course.colorHex }}
                aria-hidden
              />
              {course.code}
            </span>
          ) : (
            <span className="text-muted-foreground text-xs">{item.courseCode}</span>
          )}
          <span className={cn('ml-auto text-sm font-medium whitespace-nowrap', urgent && 'text-destructive')}>
            {formatDue(item.dueDate)}
          </span>
        </div>
        <p className="font-heading text-sm leading-snug font-medium break-words">{item.title}</p>
        {(item.marks !== undefined || item.result !== undefined || item.status !== 'todo') && (
          <p className="text-muted-foreground flex flex-wrap gap-x-3 text-xs">
            {item.status === 'submitted' ? <span>Submitted</span> : null}
            {item.status === 'closed' ? <span>Closed</span> : null}
            {item.marks !== undefined ? <span>Total marks: {item.marks}</span> : null}
            {item.result !== undefined ? <span>Result: {item.result}</span> : null}
          </p>
        )}
        {lastChange ? (
          <p className="text-muted-foreground text-xs">
            Date changed: {formatDue(lastChange.from)} → {formatDue(lastChange.to)}
          </p>
        ) : null}
        <div>
          <Button size="sm" variant="outline" onClick={() => openInLms(item.courseCode, item.type)}>
            <ExternalLinkIcon data-icon="inline-start" />
            Open in LMS
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
