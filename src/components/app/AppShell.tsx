import { useLocation } from 'react-router-dom';
import type * as React from 'react';

import { AppSidebar } from '@/components/app/AppSidebar';
import { CommandPalette } from '@/components/app/CommandPalette';
import { NAV_ENTRIES } from '@/components/app/nav';
import { Separator } from '@/components/ui/separator';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';

/**
 * Dashboard shell: real shadcn SidebarProvider + AppSidebar + SidebarInset.
 * The sidebar collapses into its Sheet drawer below md; Ctrl/Cmd+B toggles it.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const current = NAV_ENTRIES.find((entry) => pathname.startsWith(entry.to));
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
          <h1 className="truncate text-sm font-medium">{current?.label ?? 'Dashboard'}</h1>
          <div className="ml-auto">
            <CommandPalette />
          </div>
        </header>
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
