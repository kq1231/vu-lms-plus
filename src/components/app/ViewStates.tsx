import { CircleAlertIcon, RotateCcwIcon } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type * as React from 'react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

interface ViewEmptyProps {
  icon: LucideIcon;
  title: string;
  description: string;
  /** Small status chip, e.g. which milestone fills this view. */
  badge?: string;
  /** Optional call to action rendered under the badge. */
  children?: React.ReactNode;
}

/**
 * Empty state composed from shadcn primitives (Card + Badge + Button), per the
 * M5.5 direction. One shared pattern so every view reads the same.
 */
export function ViewEmpty({ icon: Icon, title, description, badge, children }: ViewEmptyProps) {
  return (
    <Card className="mx-auto w-full max-w-md border-dashed">
      <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
        <div className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-full">
          <Icon />
        </div>
        <div className="flex flex-col gap-1">
          <CardTitle className="text-base">{title}</CardTitle>
          <CardDescription className="max-w-xs text-balance">{description}</CardDescription>
        </div>
        {badge ? <Badge variant="secondary">{badge}</Badge> : null}
        {children}
      </CardContent>
    </Card>
  );
}

/** Loading placeholder: skeleton header + rows. Used by views while M4 wires data. */
export function ViewLoading({ rows = 4, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label={label}>
      <Skeleton className="h-8 w-48" />
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-16 w-full" />
      ))}
    </div>
  );
}

interface ViewErrorProps {
  title?: string;
  description: string;
  /** When given, renders a retry button wired to this handler. */
  onRetry?: () => void;
}

/** Error state for a view (shadcn Alert + retry Button). */
export function ViewError({ title = 'Something went wrong', description, onRetry }: ViewErrorProps) {
  return (
    <Alert variant="destructive" className="mx-auto max-w-md">
      <CircleAlertIcon />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-col gap-3">
        <span>{description}</span>
        {onRetry ? (
          <div>
            <Button size="sm" variant="outline" onClick={onRetry}>
              <RotateCcwIcon data-icon="inline-start" />
              Retry
            </Button>
          </div>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}
