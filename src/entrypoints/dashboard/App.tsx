import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useEffect } from 'react';

import { AppShell, NAV_ENTRIES } from '@/components/app/AppSidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  ArchiveView,
  CoursesView,
  DeadlinesView,
  InboxView,
  LecturesView,
  SettingsView,
  TodayView,
} from '@/views/views';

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
    <TooltipProvider>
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
  );
}
