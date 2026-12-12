import { BookOpenIcon, ExternalLinkIcon } from 'lucide-react';

import { PageHeader } from '@/components/app/PageHeader';
import { ViewEmpty, ViewLoading } from '@/components/app/ViewStates';
import { SyncCard } from '@/components/sync/SyncCard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { Course } from '@/core/schemas';
import { useDashboardData } from '@/hooks/useDashboardData';
import { openLmsPage } from '@/hooks/useOpenInLms';
import type { LmsPageKind } from '@/core/sync/protocol';

const PAGES: Array<{ kind: LmsPageKind; label: string }> = [
  { kind: 'courseHome', label: 'Course home' },
  { kind: 'quizzes', label: 'Quizzes' },
  { kind: 'assignments', label: 'Assignments' },
  { kind: 'gdb', label: 'GDB' },
  { kind: 'announcements', label: 'Announcements' },
];

function CourseCard({ course }: { course: Course }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <span className="inline-block size-2.5 rounded-full" style={{ backgroundColor: course.colorHex }} />
          {course.code}
        </CardTitle>
        {/* Never clamped: the full name is what tells look-alike codes apart. */}
        <CardDescription className="break-words">{course.name}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {PAGES.map(({ kind, label }) => (
          <Button key={kind} size="sm" variant="outline" onClick={() => void openLmsPage(course.code, kind)}>
            <ExternalLinkIcon data-icon="inline-start" />
            {label}
          </Button>
        ))}
      </CardContent>
    </Card>
  );
}

/** Courses: one card per synced course, each opening its real LMS pages. */
export function CoursesView() {
  const data = useDashboardData();
  if (!data) return <ViewLoading label="Loading courses" />;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Courses" description="Open any course's real LMS page in one click." />
      {data.courses.length === 0 ? (
        <ViewEmpty
          icon={BookOpenIcon}
          title="No courses yet"
          description="Your courses are imported from the LMS home page during the first sync."
          badge="Data arrives with sync"
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.courses.map((course) => (
            <CourseCard key={course.code} course={course} />
          ))}
        </div>
      )}
      <div className="flex flex-col gap-2">
        <h3 className="text-muted-foreground text-sm font-medium">Last sync, per course</h3>
        <SyncCard />
      </div>
      {data.courses.length > 0 ? (
        <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <Badge variant="outline">{data.items.length}</Badge> tracked items in total
        </p>
      ) : null}
    </div>
  );
}
