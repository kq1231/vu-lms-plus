import {
  ArchiveIcon,
  BookOpenIcon,
  CalendarClockIcon,
  InboxIcon,
  ListChecksIcon,
  SettingsIcon,
  SunIcon,
} from 'lucide-react';

import { EmptyState } from '@/components/app/EmptyState';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useSettings } from '@/settings/useSettings';

export function TodayView() {
  return (
    <EmptyState
      icon={SunIcon}
      title="Nothing due today"
      description="Once the sync engine runs (M3), today's quizzes, assignments, and GDBs will show up here."
    >
      <div className="mt-3 flex w-full flex-col gap-2">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full opacity-60" />
      </div>
    </EmptyState>
  );
}

export function DeadlinesView() {
  return (
    <EmptyState
      icon={CalendarClockIcon}
      title="No deadlines tracked yet"
      description="Deadline drift history and countdowns appear here after the first successful sync."
    />
  );
}

export function LecturesView() {
  return (
    <EmptyState
      icon={ListChecksIcon}
      title="No lectures tracked yet"
      description="Per-course lecture progress (opened vs. done) is populated in M2 when parsers land."
    />
  );
}

export function InboxView() {
  return (
    <EmptyState
      icon={InboxIcon}
      title="Inbox is empty"
      description="New announcements will wait here until you review them or let the AI summarize them (M6)."
    />
  );
}

export function CoursesView() {
  return (
    <EmptyState
      icon={BookOpenIcon}
      title="No courses yet"
      description="Your semester's courses are imported from the LMS home page during the first sync."
    />
  );
}

export function ArchiveView() {
  return (
    <EmptyState
      icon={ArchiveIcon}
      title="Archive is empty"
      description="Closed and submitted items move here automatically at the end of each week."
    />
  );
}

export function SettingsView() {
  const settings = useSettings();
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <SettingsIcon className="text-muted-foreground size-4" />
            Semester
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="semester-start" className="text-sm font-medium">
              Semester start date
            </label>
            <Input
              id="semester-start"
              type="date"
              className="max-w-xs"
              value={settings.semesterStart}
              onChange={() => {
                /* persistence lands with the full settings UI in a later task */
              }}
            />
            <p className="text-muted-foreground text-xs">
              Anchors week numbering for 3-lecture-per-week courses.
            </p>
          </div>
        </CardContent>
      </Card>
      <Card className="border-dashed">
        <CardContent className="text-muted-foreground pt-4 text-sm">
          Sync preferences, LLM provider settings, and course overrides arrive with M3/M6.
          The theme toggle already works — it lives in the sidebar.
        </CardContent>
      </Card>
    </div>
  );
}
