/**
 * The data every item view needs: all items and courses from the local DB,
 * kept live. Returns null until the first read has arrived.
 */
import { useMemo } from 'react';

import type { Course } from '@/core/schemas';
import { useLiveQuery } from '@/data/useLiveQuery';
import { listCourses, listItems } from '@/data/repos';

export interface DashboardData {
  items: import('@/core/schemas').Item[];
  courses: Course[];
  byCode: Map<string, Course>;
}

export function useDashboardData(): DashboardData | null {
  const items = useLiveQuery(listItems);
  const courses = useLiveQuery(listCourses);
  return useMemo(() => {
    if (!items || !courses) return null;
    return { items, courses, byCode: new Map(courses.map((course) => [course.code, course])) };
  }, [items, courses]);
}
