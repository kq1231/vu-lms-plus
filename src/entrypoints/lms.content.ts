/**
 * Content script for the VU LMS (M5): skin, floating button, Home overlay.
 *
 * - Detects the page kind (src/lms/detect.ts) and, for known read-only pages,
 *   applies scoped skin classes on <html> (css in src/lms/skin.css, manifest-
 *   injected). Unknown pages are never skinned.
 * - The "Classic view" kill switch (global, persisted, default skin-on for
 *   known pages) removes the classes with one click.
 * - Mounts the shadow-root floating button on every LMS page and, on
 *   Home.aspx, the dashboard overlay.
 * - The dev-only "Capture page" action lives in src/lms/capture.ts and is
 *   dynamically imported so production builds tree-shake it.
 *
 * Privacy: this script never reads password field values, never submits
 * anything and makes no network requests in M5.
 */
import { defineContentScript } from 'wxt/utils/define-content-script';

import { detectPage, pageClassOf, type PageKind } from '@/lms/detect';
import { mountFloatingUi } from '@/lms/floating';
import { createHomeOverlay } from '@/lms/overlay';
import { initSyncClient } from '@/lms/sync/client';
import {
  getClassicView,
  getTheme,
  onClassicViewChange,
  onThemeChange,
  type SkinTheme,
} from '@/settings/skin';

// Manifest-level CSS: applies the moment the classes below exist.
import '@/lms/skin.css';

const SKIN_CLASS = 'vlp-skin';
const THEME_CLASSES = { dark: 'vlp-dark', light: 'vlp-light' } as const;

export default defineContentScript({
  matches: ['https://vulms.vu.edu.pk/*'],
  runAt: 'document_start',

  async main(ctx) {
    const root = document.documentElement;
    if (!root) return;

    let pageKind: PageKind = detectPage(location.pathname);
    let classic = await getClassicView();
    let theme: SkinTheme = await getTheme();

    function syncClasses(): void {
      for (const cls of [...root.classList]) {
        if (cls.startsWith('vlp-')) root.classList.remove(cls);
      }
      const skinOn = !classic && pageKind !== 'other';
      if (skinOn) {
        root.classList.add(SKIN_CLASS);
        const pageClass = pageClassOf(pageKind);
        if (pageClass) root.classList.add(pageClass);
        root.classList.add(theme === 'light' ? THEME_CLASSES.light : THEME_CLASSES.dark);
      }
    }

    // Apply as early as possible (document_start) to avoid a flash of the
    // unskinned page.
    syncClasses();

    // Verify the pathname decision against DOM markers once the page exists.
    // If VU changed the markup, fail safe: drop the skin for this page.
    const verify = (): void => {
      const verified = detectPage(location.pathname, document);
      if (verified !== pageKind) {
        console.warn(
          `[vlp] expected a ${pageKind} page at ${location.pathname} but its DOM markers are missing; skin disabled (Classic view for this page).`,
        );
        pageKind = verified;
        syncClasses();
      }
    };

    const unClassic = onClassicViewChange((value) => {
      classic = value;
      syncClasses();
    });
    const unTheme = onThemeChange((value) => {
      theme = value;
      syncClasses();
    });
    ctx.onInvalidated(() => {
      unClassic();
      unTheme();
      syncClasses(); // leave the page exactly as we found it
    });

    document.addEventListener('DOMContentLoaded', verify, { once: true });

    // Sync engine client (M3): registers this tab with the background and
    // answers its commands. Strictly read-only; see src/lms/sync/.
    initSyncClient(ctx);

    // Floating button (all pages) + Home overlay (Home.aspx only), after body.
    const mountUi = async (): Promise<void> => {
      const overlay = pageKind === 'home' ? await createHomeOverlay(ctx) : null;
      await mountFloatingUi(ctx, {
        allowOverlay: pageKind === 'home',
        openOverlay: () => overlay?.open(),
      });
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => void mountUi(), { once: true });
    } else {
      void mountUi();
    }
  },
});
