/**
 * Thin, typed repositories over the Dexie tables. Repositories are the only
 * data access the UI is allowed to use; they validate writes with zod.
 */
import { AnnouncementSchema, CourseSchema, ItemSchema, type Announcement, type Course, type Item } from '@/core/schemas';
import { db } from './db';

// --- Courses ---

export function listCourses(): Promise<Course[]> {
  return db.courses.orderBy('code').toArray();
}

export function getCourse(code: string): Promise<Course | undefined> {
  return db.courses.get(code);
}

export function putCourse(course: Course): Promise<string> {
  const parsed = CourseSchema.parse(course);
  return db.courses.put(parsed);
}

// --- Items ---

export function listItems(): Promise<Item[]> {
  return db.items.toArray();
}

export function listItemsForCourse(courseCode: string): Promise<Item[]> {
  return db.items.where('courseCode').equals(courseCode).toArray();
}

/** Insert or update a batch of items in one transaction; validates each row. */
export async function upsertItems(items: Item[]): Promise<number> {
  const parsed = items.map((i) => ItemSchema.parse(i));
  await db.items.bulkPut(parsed);
  return parsed.length;
}

export function getItem(id: string): Promise<Item | undefined> {
  return db.items.get(id);
}

// --- Announcements ---

export function listAnnouncementsForCourse(courseCode: string): Promise<Announcement[]> {
  return db.announcements.where('courseCode').equals(courseCode).toArray();
}

export function listAnnouncements(): Promise<Announcement[]> {
  return db.announcements.toArray();
}

/** Insert or update a batch of announcements; validates each row. */
export async function upsertAnnouncements(list: Announcement[]): Promise<number> {
  const parsed = list.map((a) => AnnouncementSchema.parse(a));
  await db.announcements.bulkPut(parsed);
  return parsed.length;
}
