import '@fontsource-variable/inter';
import '@/styles/dashboard.css';

import { CalendarClockIcon, ExternalLinkIcon } from 'lucide-react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { initSettings } from '@/settings/useSettings';

void initSettings();

const root = document.getElementById('root');
if (!root) throw new Error('#root not found');

createRoot(root).render(
  <StrictMode>
    <div className="w-80 p-3">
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
        <CardContent className="flex items-center justify-between">
          <Badge variant="secondary">0 due</Badge>
          <span className="text-muted-foreground text-xs">
            Open the dashboard from the toolbar icon.
          </span>
          <ExternalLinkIcon className="text-muted-foreground size-3.5" />
        </CardContent>
      </Card>
    </div>
  </StrictMode>,
);
