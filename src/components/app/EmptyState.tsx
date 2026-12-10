import type { LucideIcon } from 'lucide-react';
import type * as React from 'react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  /** Optional extra content (e.g. skeletons for the loading look). */
  children?: React.ReactNode;
}

/**
 * Shared empty-state used by all dashboard views in M1 — no real data
 * plumbing exists yet (M2/M3), so every view renders this.
 */
export function EmptyState({ icon: Icon, title, description, children }: EmptyStateProps) {
  return (
    <Card className="mx-auto w-full max-w-md border-dashed">
      <CardContent className="flex flex-col items-center gap-3 pt-2 text-center">
        <div className="bg-accent text-muted-foreground flex size-12 items-center justify-center rounded-full">
          <Icon className="size-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-semibold">{title}</h2>
          <p className="text-muted-foreground text-sm">{description}</p>
        </div>
        <Badge variant="secondary" className="mt-1">
          Coming in a later milestone
        </Badge>
        {children}
      </CardContent>
    </Card>
  );
}
