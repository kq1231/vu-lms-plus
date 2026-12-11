import '@fontsource-variable/inter';
import '@/styles/dashboard.css';

import { CalendarClockIcon, ExternalLinkIcon } from 'lucide-react';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { ThemeBridge } from '@/components/app/ThemeBridge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { countDueWithin24h } from '@/core/categorize/buckets';
import { listItems } from '@/data/repos';
import { initSettings } from '@/settings/useSettings';

void initSettings();

/** Real due-within-24h count from the DB (kept in sync by the M3 engine). */
function DueBadge() {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    void (async () => {
      try {
        const items = await listItems();
        setCount(countDueWithin24h(items, new Date()));
      } catch {
        setCount(0);
      }
    })();
  }, []);
  return <Badge variant="secondary">{count === null ? '…' : `${count} due`}</Badge>;
}

const root = document.getElementById('root');
if (!root) throw new Error('#root not found');

createRoot(root).render(
  <StrictMode>
    <ThemeBridge>
      <div className="w-80">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <CalendarClockIcon className="text-primary size-4" />
              Today
            </CardTitle>
            <CardDescription className="text-xs">
              Due items for today appear here once sync lands (M3).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DueBadge />
          </CardContent>
          <CardFooter className="justify-between gap-2">
            <span className="text-muted-foreground text-xs">Open the dashboard for the full view.</span>
            <Button asChild size="sm">
              <a href="dashboard.html" target="_blank" rel="noreferrer">
                Dashboard
                <ExternalLinkIcon data-icon="inline-end" />
              </a>
            </Button>
          </CardFooter>
        </Card>
      </div>
    </ThemeBridge>
  </StrictMode>,
);
