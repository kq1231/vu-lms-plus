import { SunIcon } from 'lucide-react';
import { NavLink } from 'react-router-dom';

import { PageHeader } from '@/components/app/PageHeader';
import { ViewEmpty } from '@/components/app/ViewStates';
import { Button } from '@/components/ui/button';

export function TodayView() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Today" description="Quizzes, assignments and GDBs that need you today." />
      <ViewEmpty
        icon={SunIcon}
        title="Nothing due today"
        description="Once the sync engine runs, everything due today shows up here automatically."
        badge="Data arrives with sync (M3)"
      >
        <Button asChild variant="outline" size="sm">
          <NavLink to="/courses">Browse courses</NavLink>
        </Button>
      </ViewEmpty>
    </div>
  );
}
