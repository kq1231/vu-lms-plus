import { MoonIcon, SunIcon } from 'lucide-react';

import { updateSettings, useSettingsTheme } from '@/settings/useSettings';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarMenuButton, SidebarMenuItem, SidebarMenu } from '@/components/ui/sidebar';

/** Theme picker for the sidebar footer: persisted via the settings store. */
export function ThemeMenu() {
  const theme = useSettingsTheme((s) => s.theme);
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton tooltip="Theme">
              {theme === 'dark' ? <MoonIcon /> : <SunIcon />}
              <span>Theme</span>
              <span className="text-muted-foreground ml-auto text-xs capitalize">{theme}</span>
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" sideOffset={4}>
            <DropdownMenuGroup>
              <DropdownMenuRadioGroup
                value={theme}
                onValueChange={(value) => void updateSettings({ theme: value as 'dark' | 'light' })}
              >
                <DropdownMenuRadioItem value="light">
                  <SunIcon />
                  Light
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="dark">
                  <MoonIcon />
                  Dark
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
