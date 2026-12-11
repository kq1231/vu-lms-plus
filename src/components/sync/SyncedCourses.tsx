/**
 * Synced courses list (M3): the dashboard's view of what the sync engine
 * stored — one card per course with item/notice counts and, when loaded,
 * the cached lecture numbers. Includes the on-demand "Load lectures" action
 * (M3 f; the background caches it for 12 h). Reads the DB only — never the
 * LMS. Kept deliberately minimal: the full Courses view is M4.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { GraduationCapIcon, Loader2Icon, RefreshCwIcon } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useSyncActions, useSyncStatus } from '@/hooks/useSyncStatus';
import { listAnnouncementsForCourse, listCourses, listItemsForCourse } from '@/data/repos';
import type { Course } from '@/core/schemas';

interface CourseRow {
  course: Course;
  itemCount: number;
  announcementCount: number;
}

function lecturesText(course: Course): string | null {
  const stats = course.lectureStats;
  if (!stats) return null;
  const opened = stats.lessonsOpened === null ? '?' : String(stats.lessonsOpened);
  return `${opened}/${stats.lessonsTotal} opened · ${stats.lessonsDone} watched`;
}

export function SyncedCourses({ fallback = null }: { fallback?: ReactNode }) {
  const status = useSyncStatus();
  const actions = useSyncActions();
  const [rows, setRows] = useState<CourseRow[] | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const courses = await listCourses();
      const withCounts = await Promise.all(
        courses.map(async (course) => ({
          course,
          itemCount: (await listItemsForCourse(course.code)).length,
          announcementCount: (await listAnnouncementsForCourse(course.code)).length,
        })),
      );
      setRows(withCounts);
    } catch {
      setRows([]);
    }
  }, []);

  // Reload whenever a sync run changes state.
  useEffect(() => {
    void reload();
  }, [reload, status]);

  const loadLectures = async (courseCode: string): Promise<void> => {
    setLoading(courseCode);
    setNotice(null);
    const result = await actions.loadLectures(courseCode);
    setLoading(null);
    if (result.ok) {
      setNotice(result.cached ? `Lectures for ${courseCode} served from cache.` : `Lectures for ${courseCode} updated.`);
    } else {
      setNotice(`Lectures for ${courseCode} failed: ${result.error}`);
    }
    await reload();
  };

  if (rows === null) return null;
  if (rows.length === 0) return <>{fallback}</>;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map(({ course, itemCount, announcementCount }) => {
          const lectures = lecturesText(course);
          return (
            <Card key={course.code}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <span className="inline-block size-2.5 rounded-full" style={{ backgroundColor: course.colorHex }} />
                  {course.code}
                </CardTitle>
                <CardDescription className="line-clamp-2">{course.name}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary">{itemCount} items</Badge>
                  <Badge variant="secondary">{announcementCount} notices</Badge>
                  {lectures ? <Badge variant="outline">{lectures}</Badge> : null}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void loadLectures(course.code)}
                  disabled={loading !== null}
                >
                  {loading === course.code ? (
                    <Loader2Icon data-icon="inline-start" className="animate-spin" />
                  ) : (
                    <GraduationCapIcon data-icon="inline-start" />
                  )}
                  {lectures ? 'Reload lectures' : 'Load lectures'}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
      {notice ? (
        <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <RefreshCwIcon className="size-3.5" aria-hidden />
          {notice}
        </p>
      ) : null}
    </div>
  );
}
