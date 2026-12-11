import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';

import { AppShell } from '@/components/app/AppShell';
import { NAV_ENTRIES } from '@/components/app/nav';
import { ThemeBridge } from '@/components/app/ThemeBridge';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  ArchiveView,
  CoursesView,
  DeadlinesView,
  InboxView,
  LecturesView,
  SettingsView,
  TodayView,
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
          <Routes>
            <Route path="/" element={<Navigate to="/today" replace />} />
            <Route path="/today" element={<TodayView />} />
            <Route path="/deadlines" element={<DeadlinesView />} />
            <Route path="/lectures" element={<LecturesView />} />
            <Route path="/inbox" element={<InboxView />} />
            <Route path="/courses" element={<CoursesView />} />
            <Route path="/archive" element={<ArchiveView />} />
            <Route path="/settings" element={<SettingsView />} />
            <Route path="*" element={<Navigate to="/today" replace />} />
          </Routes>
        </AppShell>
      </TooltipProvider>
    </ThemeBridge>
  );
}
