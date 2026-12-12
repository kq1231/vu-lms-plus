/**
 * A "type box" on the Dashboard: everything of one kind (quizzes,
 * assignments, GDBs) in a compact list, with how many are open, missed or
 * submitted. The Dashboard gives the box a height; a longer list scrolls.
 */
import type { LucideIcon } from 'lucide-react';

import { ItemRow } from '@/components/items/ItemRow';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { OUTCOME_LABEL, outcomeOf } from '@/core/categorize/filters';
import type { Course, Item } from '@/core/schemas';

export function TypeBox({
  icon: Icon,
  title,
  items,
  byCode,
}: {
  icon: LucideIcon;
  title: string;
  items: Item[];
  byCode: Map<string, Course>;
}) {
  const now = new Date();
  // Soonest deadline first; anything already due or past stays on top.
  const sorted = items.slice().sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const counts = { open: 0, missed: 0, submitted: 0 };
  for (const item of items) counts[outcomeOf(item, now)] += 1;

  return (
    <Card className="flex h-full min-h-0 flex-col gap-3 pb-0">
      <CardHeader className="pb-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Icon className="size-4" aria-hidden />
          {title}
          <span className="text-muted-foreground text-sm font-normal tabular-nums">{items.length}</span>
        </CardTitle>
        <p className="text-muted-foreground text-xs">
          {(['open', 'missed', 'submitted'] as const)
            .filter((outcome) => counts[outcome] > 0)
            .map((outcome) => `${counts[outcome]} ${OUTCOME_LABEL[outcome].toLowerCase()}`)
            .join(' · ') || '\u00a0'}
        </p>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col">
        <ScrollArea className="min-h-0 flex-1">
          {/* The gap below the list scrolls with it, so the box has no dead strip at the bottom. */}
          <div className="flex flex-col gap-2 pr-2 pb-6">
            {sorted.length === 0 ? (
              <p className="text-muted-foreground text-sm">Nothing of this kind right now.</p>
            ) : (
              sorted.map((item) => <ItemRow key={item.id} item={item} course={byCode.get(item.courseCode)} />)
            )}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
