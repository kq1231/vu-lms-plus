import type * as React from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  /** Optional right-aligned actions (buttons, selects…). */
  children?: React.ReactNode;
}

/** Small page-header pattern used at the top of every view. */
export function PageHeader({ title, description, children }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-lg font-semibold tracking-tight">{title}</h2>
        {description ? <p className="text-muted-foreground text-sm">{description}</p> : null}
      </div>
      {children ? <div className="flex items-center gap-2">{children}</div> : null}
    </div>
  );
}
