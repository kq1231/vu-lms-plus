/**
 * The four categories users care about (plan §6):
 * Do (assignments, quizzes, GDBs, lectures, labs), Attend (live sessions and
 * meetings), Exams (mid and final dates), Know (notices from announcements).
 */
import type { Item } from '../schemas';

export type UserCategory = 'do' | 'attend' | 'exams' | 'know';

export function categoryFor(item: Item): UserCategory {
  switch (item.type) {
    case 'exam':
      return 'exams';
    case 'session':
      return 'attend';
    case 'notice':
      return 'know';
    default:
      return 'do';
  }
}

export function groupByCategory<T extends Item>(items: T[]): Record<UserCategory, T[]> {
  const groups: Record<UserCategory, T[]> = { do: [], attend: [], exams: [], know: [] };
  for (const item of items) groups[categoryFor(item)].push(item);
  return groups;
}
