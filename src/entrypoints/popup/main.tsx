import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/merriweather';
import '@/styles/dashboard.css';

import { ExternalLinkIcon } from 'lucide-react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { SyncControls } from '@/components/sync/SyncControls';
import { ThemeBridge } from '@/components/app/ThemeBridge';
import { Toaster } from '@/components/ui/sonner';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { countDueWithin24h } from '@/core/categorize/buckets';
import { useLiveQuery } from '@/data/useLiveQuery';
import { listItems } from '@/data/repos';
import { openLmsHome } from '@/hooks/useOpenInLms';
import { initSettings } from '@/settings/useSettings';

void initSettings();

/** Toolbar popup: what is due soon, a sync button on the shared state, and the two places to go. */
function Popup() {
  const items = useLiveQuery(listItems);
  const due = items ? countDueWithin24h(items, new Date()) : null;
  return (
    <div className="flex w-80 flex-col gap-4 bg-background p-4 text-foreground">
      <div className="flex items-baseline justify-between">
        <span className="font-heading text-sm font-semibold">VU LMS Plus</span>
        <span className="text-muted-foreground text-xs">Urgent</span>
      </div>
      <div className="flex items-center gap-3">
        <div
          className={
            due === null
              ? 'text-3xl font-semibold tabular-nums'
              : due > 0
                ? 'text-destructive text-3xl font-semibold tabular-nums'
                : 'text-3xl font-semibold tabular-nums'
          }
          aria-live="polite"
        >
          {due === null ? '…' : due}
        </div>
        <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
          {due === 1 ? 'item due within 24 hours' : 'items due within 24 hours'}
        </div>
      </div>
      <Separator />
      <SyncControls />
      <Separator />
      <div className="grid grid-cols-2 gap-2">
        <Button asChild size="sm" className="w-full">
          <a href="dashboard.html#/dashboard" target="_blank" rel="noreferrer">
            Dashboard
            <ExternalLinkIcon data-icon="inline-end" />
          </a>
        </Button>
        <Button size="sm" variant="outline" className="w-full" onClick={() => void openLmsHome()}>
          Open LMS
          <ExternalLinkIcon data-icon="inline-end" />
        </Button>
      </div>
    </div>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('#root not found');

createRoot(root).render(
  <StrictMode>
    <ThemeBridge>
      <Popup />
      <Toaster position="top-center" />
    </ThemeBridge>
  </StrictMode>,
);
