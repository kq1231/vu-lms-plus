/**
 * Filter chips for item lists: one row per group (course, kind, how it
 * stands). A chip toggles on and off; several chips in a row widen the
 * selection. Only courses and kinds that exist in the data are offered.
 */
import type * as React from 'react';
import { XIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  ITEM_TYPE_LABEL,
  OUTCOME_LABEL,
  isFiltering,
  outcomeOf,
  type ItemFilters,
  type Outcome,
} from '@/core/categorize/filters';
import { useItemFilters, type FilterPage } from '@/hooks/useItemFilters';
import { cn } from '@/lib/utils';
import type { Course, Item, ItemType } from '@/core/schemas';

const OUTCOMES: Outcome[] = ['open', 'missed', 'submitted'];

function Chip({ active, children, onClick }: { active: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <Button
      size="xs"
      variant={active ? 'default' : 'outline'}
      aria-pressed={active}
      onClick={onClick}
      className="rounded-full"
    >
      {children}
    </Button>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-muted-foreground w-14 shrink-0 text-xs">{label}</span>
      {children}
    </div>
  );
}

export type FilterRow = 'course' | 'type' | 'status';
/** For pages with nothing open (the Archive). */
export const WITHOUT_OPEN: Outcome[] = ['missed', 'submitted'];

const DEFAULT_ROWS: FilterRow[] = ['course', 'type', 'status'];

export function FilterChips({
  items = [],
  courses,
  page,
  rows = DEFAULT_ROWS,
  outcomes = OUTCOMES,
}: {
  /** Whose chips these are: every page keeps its own selection. */
  page: FilterPage;
  /** The list being filtered; needed for the Type and Status rows only. */
  items?: Item[];
  courses: Course[];
  /** Which chip rows to show; every row by default. */
  rows?: FilterRow[];
  outcomes?: Outcome[];
}) {
  const filters = useItemFilters(page);
  const now = new Date();
  const show = (row: FilterRow) => rows.includes(row);
  const types = (Object.keys(ITEM_TYPE_LABEL) as ItemType[]).filter((type) => items.some((item) => item.type === type));
  const count = (of: () => Item[]): number => of().length;

  return (
    <div className={cn('flex flex-col gap-2 rounded-lg border p-3', isFiltering(filters) && 'border-primary/50')} aria-label="Filters">
      {show('course') ? (
      <Row label="Course">
        {courses.map((course) => {
          const active = filters.courses.includes(course.code);
          return (
            <Chip key={course.code} active={active} onClick={() => filters.toggle('courses', course.code)}>
              <span className="inline-block size-2 rounded-full" style={{ backgroundColor: course.colorHex }} aria-hidden />
              {course.code}
            </Chip>
          );
        })}
      </Row>
      ) : null}
      {show('type') && types.length > 0 ? (
        <Row label="Type">
          {types.map((type) => (
            <Chip key={type} active={filters.types.includes(type)} onClick={() => filters.toggle('types', type)}>
              {ITEM_TYPE_LABEL[type]}
            </Chip>
          ))}
        </Row>
      ) : null}
      {show('status') ? (
      <Row label="Status">
        {outcomes.map((outcome) => (
          <Chip
            key={outcome}
            active={filters.outcomes.includes(outcome)}
            onClick={() => filters.toggle('outcomes', outcome)}
          >
            {OUTCOME_LABEL[outcome]}
            <span className="text-muted-foreground ml-1 tabular-nums">
              {count(() => items.filter((item) => outcomeOf(item, now) === outcome))}
            </span>
          </Chip>
        ))}
        {isFiltering(filters) ? (
          <Button size="xs" variant="ghost" className="ml-auto" onClick={filters.clear}>
            <XIcon data-icon="inline-start" />
            Clear
          </Button>
        ) : null}
      </Row>
      ) : null}
    </div>
  );
}
