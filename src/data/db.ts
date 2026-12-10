/**
 * Dexie database (IndexedDB, local only). Tables exist from M1 even though
 * nothing populates them until M2/M3.
 */
import Dexie, { type EntityTable } from 'dexie';

import type { Announcement, Course, Item } from '@/core/schemas';

export type SettingsRecord = { key: 'settings'; value: unknown };

export class VulpDb extends Dexie {
  courses!: EntityTable<Course, 'code'>;
  items!: EntityTable<Item, 'id'>;
  announcements!: EntityTable<Announcement, 'id'>;

  constructor() {
    super('vu-lms-plus');
    this.version(1).stores({
      courses: 'code',
      items: 'id, courseCode, dueDate, [courseCode+dueDate]',
      announcements: 'id, courseCode, hash, state, postedDate',
    });
  }
}

export const db = new VulpDb();
