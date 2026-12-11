import { NavLink, useLocation } from 'react-router-dom';

import { openLmsHome } from '@/hooks/useOpenInLms';
import { ThemeMenu } from '@/components/app/ThemeMenu';
import { NAV_ENTRIES } from '@/components/app/nav';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';

/**
 * Dashboard navigation built from the real shadcn Sidebar components
 * (registry code in src/components/ui/sidebar.tsx). Below md the sidebar
 * collapses into its Sheet-based mobile drawer, driven by SidebarTrigger.
 */
export function AppSidebar() {
  const { pathname } = useLocation();
  const { setOpenMobile } = useSidebar();
  return (
    <Sidebar>
      <SidebarHeader>
        <div className="flex items-center gap-2 px-2 py-1.5">
          <div className="text-muted-foreground flex size-8 shrink-0 items-center justify-center">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              className="size-6"
              fill="currentColor"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" />
              <path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5z" />
              <path d="M22 10v6" fill="none" />
            </svg>
          </div>
          <div className="min-w-0 leading-tight">
            <span className="font-heading truncate text-sm font-semibold">VU LMS Plus</span>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Dashboard</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV_ENTRIES.map((entry) => {
                const Icon = entry.icon;
                return (
                  <SidebarMenuItem key={entry.to}>
                    {entry.external ? (
                      <SidebarMenuButton tooltip={entry.label} onClick={() => void openLmsHome()}>
                        <Icon />
                        <span>{entry.label}</span>
                      </SidebarMenuButton>
                    ) : null}
                    {!entry.external ? (
                    <SidebarMenuButton asChild isActive={pathname.startsWith(entry.to)} tooltip={entry.label}>
                      {/* Clicking a view closes the mobile drawer (the registry
                          sidebar leaves that to the app; no-op on desktop). */}
                      <NavLink to={entry.to} onClick={() => setOpenMobile(false)}>
                        <Icon />
                        <span>{entry.label}</span>
                      </NavLink>
                    </SidebarMenuButton>
                    ) : null}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <ThemeMenu />
      </SidebarFooter>
    </Sidebar>
  );
}
