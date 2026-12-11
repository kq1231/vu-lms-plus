import { SunIcon } from 'lucide-react';
import { NavLink } from 'react-router-dom';

import { PageHeader } from '@/components/app/PageHeader';
import { ViewEmpty } from '@/components/app/ViewStates';
import { SyncCard } from '@/components/sync/SyncCard';
import { Button } from '@/components/ui/button';

export function TodayView() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Today" description="Quizzes, assignments and GDBs that need you today." />
      <SyncCard />
      <ViewEmpty
        icon={SunIcon}
        title="Nothing due today"
        description="Once a sync has run, everything due today shows up here (full Today view comes with the dashboard milestone)."
        badge="Sync engine is live — run a sync above"
      >
        <Button asChild variant="outline" size="sm">
          <NavLink to="/courses">Browse courses</NavLink>
        </Button>
      </ViewEmpty>
    </div>
  );
}
