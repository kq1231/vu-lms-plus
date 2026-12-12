import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';

import { AiActivity } from '@/components/ai/AiActivity';
import { AppShell } from '@/components/app/AppShell';
import { NAV_ENTRIES } from '@/components/app/nav';
import { ThemeBridge } from '@/components/app/ThemeBridge';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  ArchiveView,
  CoursesView,
  DashboardView,
  DeadlinesView,
  InboxView,
  SettingsView,
} from '@/views';

function PageTitle() {
  const location = useLocation();
  const entry = NAV_ENTRIES.find((e) => location.pathname.startsWith(e.to));
  useEffect(() => {
    document.title = entry ? `${entry.label} — VU LMS Plus` : 'VU LMS Plus';
  }, [entry]);
  return null;
}

export function App() {
  return (
    <ThemeBridge>
      <TooltipProvider delayDuration={200}>
        <AppShell>
          <PageTitle />
          <AiActivity />
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            {/* /today was the old name of the dashboard; old links keep working. */}
            <Route path="/today" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardView />} />
            <Route path="/deadlines" element={<DeadlinesView />} />
            <Route path="/inbox" element={<InboxView />} />
            <Route path="/courses" element={<CoursesView />} />
            <Route path="/archive" element={<ArchiveView />} />
            <Route path="/settings" element={<SettingsView />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </AppShell>
      </TooltipProvider>
    </ThemeBridge>
  );
}
