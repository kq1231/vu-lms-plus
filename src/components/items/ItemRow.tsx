/**
 * One activity as a single compact line (for the Dashboard's type boxes and
 * other tight lists); ItemCard is the full version.
 */
import { ExternalLinkIcon } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { isUrgent } from '@/components/items/ItemCard';
import { OUTCOME_LABEL, outcomeOf } from '@/core/categorize/filters';
import { parseIsoLocal } from '@/core/dates';
import type { Course, Item } from '@/core/schemas';
import { useOpenInLms } from '@/hooks/useOpenInLms';
import { cn } from '@/lib/utils';

export function ItemRow({ item, course, date = 'due' }: { item: Item; course?: Course; date?: 'due' | 'start' }) {
  const openInLms = useOpenInLms();
  const now = new Date();
  const urgent = isUrgent(item, now);
  // Date only (no clock time) so course and deadline share one line.
  // "start" shows when it opens (lists of what is coming); falls back if there is no start date.
  const shown = date === 'start' ? (item.startDate ?? item.dueDate) : item.dueDate;
  const day = parseIsoLocal(shown);
  const when = day ? day.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) : 'no date';
  const outcome = outcomeOf(item, now);
  return (
    <div className={cn('flex flex-col gap-1 rounded-md border p-2.5', urgent && 'border-destructive')}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs whitespace-nowrap">
          <span
            className="inline-block size-2 rounded-full"
            style={{ backgroundColor: course?.colorHex ?? '#a1a1aa' }}
            aria-hidden
          />
          {item.courseCode}
        </span>
        <span className={cn('ml-auto text-xs font-medium whitespace-nowrap', urgent ? 'text-destructive' : 'text-muted-foreground')}>
          {when}
        </span>
      </div>
      <p className="font-heading text-sm leading-snug font-medium break-words">{item.title}</p>
      <div className="flex items-center gap-1.5">
        {outcome !== 'open' ? (
          <Badge variant={outcome === 'missed' ? 'destructive' : 'outline'}>{OUTCOME_LABEL[outcome]}</Badge>
        ) : null}
        <Button size="xs" variant="ghost" className="ml-auto" onClick={() => openInLms(item.courseCode, item.type)}>
          <ExternalLinkIcon data-icon="inline-start" />
          LMS
        </Button>
      </div>
    </div>
  );
}
