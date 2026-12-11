import type { LucideIcon } from 'lucide-react';
import {
  ArchiveIcon,
  BookOpenIcon,
  CalendarClockIcon,
  InboxIcon,
  ListChecksIcon,
  SettingsIcon,
  SunIcon,
} from 'lucide-react';

export interface NavEntry {
  /** Hash route path (react-router). */
  to: string;
  label: string;
  icon: LucideIcon;
}

/** The 7 dashboard views; single source for the sidebar and command palette. */
export const NAV_ENTRIES: NavEntry[] = [
  { to: '/today', label: 'Today', icon: SunIcon },
  { to: '/deadlines', label: 'Deadlines', icon: CalendarClockIcon },
  { to: '/lectures', label: 'Lectures', icon: ListChecksIcon },
  { to: '/inbox', label: 'Inbox', icon: InboxIcon },
  { to: '/courses', label: 'Courses', icon: BookOpenIcon },
  { to: '/archive', label: 'Archive', icon: ArchiveIcon },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
];
