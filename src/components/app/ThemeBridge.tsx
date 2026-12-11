import { ThemeProvider } from 'next-themes';
import type * as React from 'react';

import { useSettingsTheme } from '@/settings/useSettings';

/**
 * Bridges the persisted `theme` setting into next-themes' class strategy:
 * - `dark`/`light` class is applied to <html> (stock shadcn strategy;
 *   index.html hardcodes class="dark" so the dark default paints first).
 * - The shadcn Sonner Toaster (which reads next-themes' useTheme) follows.
 * forcedTheme keeps next-themes read-only: it never writes its own storage key.
 */
export function ThemeBridge({ children }: { children: React.ReactNode }) {
  const theme = useSettingsTheme((s) => s.theme);
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="dark"
      themes={['dark', 'light']}
      forcedTheme={theme}
      disableTransitionOnChange
    >
      {children}
    </ThemeProvider>
  );
}
