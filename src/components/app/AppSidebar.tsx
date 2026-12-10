import {
  ArchiveIcon,
  BookOpenIcon,
  CalendarClockIcon,
  GraduationCapIcon,
  InboxIcon,
  ListChecksIcon,
  SettingsIcon,
  SunIcon,
  MoonIcon,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import type * as React from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { updateSettings, useSettings } from '@/settings/useSettings';

interface NavEntry {
  to: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_ENTRIES: NavEntry[] = [
  { to: '/today', label: 'Today', icon: SunIcon },
  { to: '/deadlines', label: 'Deadlines', icon: CalendarClockIcon },
  { to: '/lectures', label: 'Lectures', icon: ListChecksIcon },
  { to: '/inbox', label: 'Inbox', icon: InboxIcon },
  { to: '/courses', label: 'Courses', icon: BookOpenIcon },
  { to: '/archive', label: 'Archive', icon: ArchiveIcon },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
];

function ThemeToggle() {
  const settings = useSettings();
  const isDark = settings.theme === 'dark';
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          onClick={() => void updateSettings({ theme: isDark ? 'light' : 'dark' })}
        >
          {isDark ? <SunIcon /> : <MoonIcon />}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="right">{isDark ? 'Light theme' : 'Dark theme'}</TooltipContent>
    </Tooltip>
  );
}

function NavItem({ entry }: { entry: NavEntry }) {
  const Icon = entry.icon;
  return (
    <NavLink
      to={entry.to}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
          isActive
            ? 'bg-sidebar-accent text-sidebar-accent-foreground'
            : 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground',
        )
      }
    >
      <Icon className="size-4 shrink-0" />
      <span className="truncate">{entry.label}</span>
    </NavLink>
  );
}

function SidebarBody() {
  return (
    <div className="flex h-full flex-col gap-1 p-3">
      <div className="flex items-center gap-2 px-2 py-3">
        <div className="bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-lg">
          <GraduationCapIcon className="size-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">VU LMS Plus</p>
          <p className="text-muted-foreground text-xs">Dashboard</p>
        </div>
        <Badge variant="secondary" className="ml-auto">
          M1
        </Badge>
      </div>
      <Separator className="my-1" />
      <nav className="flex flex-1 flex-col gap-1">
        {NAV_ENTRIES.map((entry) => (
          <NavItem key={entry.to} entry={entry} />
        ))}
      </nav>
      <Separator className="my-1" />
      <div className="flex items-center justify-between px-2 py-1">
        <span className="text-muted-foreground text-xs">Theme</span>
        <ThemeToggle />
      </div>
    </div>
  );
}

/** Icon-only horizontal nav for narrow (<768px) widths. */
function MobileNav() {
  return (
    <nav className="bg-sidebar text-sidebar-foreground border-b sticky top-0 z-10 flex items-center gap-1 overflow-x-auto px-2 py-2">
      <div className="bg-primary text-primary-foreground mr-1 flex size-7 shrink-0 items-center justify-center rounded-md">
        <GraduationCapIcon className="size-4" />
      </div>
      {NAV_ENTRIES.map((entry) => {
        const Icon = entry.icon;
        return (
          <NavLink
            key={entry.to}
            to={entry.to}
            aria-label={entry.label}
            className={({ isActive }) =>
              cn(
                'flex size-8 shrink-0 items-center justify-center rounded-md',
                isActive
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                  : 'text-muted-foreground hover:text-sidebar-foreground',
              )
            }
          >
            <Icon className="size-4" />
          </NavLink>
        );
      })}
      <div className="ml-auto shrink-0">
        <ThemeToggle />
      </div>
    </nav>
  );
}

/** Dashboard shell: fixed sidebar from md up, horizontal icon bar below. */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <aside className="bg-sidebar text-sidebar-foreground border-r hidden w-56 shrink-0 md:block">
        <div className="sticky top-0 h-dvh">
          <SidebarBody />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="md:hidden">
          <MobileNav />
        </div>
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
