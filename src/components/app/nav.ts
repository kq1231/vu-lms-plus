import type { LucideIcon } from 'lucide-react';
import {
  ArchiveIcon,
  BookOpenIcon,
  CalendarClockIcon,
  ExternalLinkIcon,
  InboxIcon,
  SettingsIcon,
  SunIcon,
} from 'lucide-react';

export interface NavEntry {
  /** Hash route path (react-router); ignored for external entries. */
  to: string;
  label: string;
  icon: LucideIcon;
  /** Not a dashboard view: an action (e.g. opening the real LMS). */
  external?: boolean;
}

/** The dashboard views plus the LMS shortcut; single source for sidebar and command palette. */
export const NAV_ENTRIES: NavEntry[] = [
  { to: '/today', label: 'Today', icon: SunIcon },
  { to: '/deadlines', label: 'Deadlines', icon: CalendarClockIcon },
  { to: '/inbox', label: 'Inbox', icon: InboxIcon },
  { to: '/courses', label: 'Courses', icon: BookOpenIcon },
  { to: '/archive', label: 'Archive', icon: ArchiveIcon },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
  { to: '/lms', label: 'Open LMS', icon: ExternalLinkIcon, external: true },
];
