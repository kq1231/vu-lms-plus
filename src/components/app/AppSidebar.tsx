import { GraduationCapIcon } from 'lucide-react';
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
  SidebarRail,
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
          <div className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-lg">
            <GraduationCapIcon />
          </div>
          <div className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-sm font-semibold">VU LMS Plus</span>
            <span className="text-muted-foreground truncate text-xs">unofficial</span>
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
      <SidebarRail />
    </Sidebar>
  );
}
