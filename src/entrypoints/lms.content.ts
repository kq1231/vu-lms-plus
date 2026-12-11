/**
 * Content script for the VU LMS.
 *
 * - Dark theme on every LMS page, login included (src/lms/dark.ts): a CSS
 *   invert filter on <html>, with media inverted back. Nothing on the page is
 *   restyled, rebuilt or hidden; login fields and buttons are never touched.
 * - Floating "V+" button on every page (dashboard link, dark toggle, sync).
 * - Sync engine client (src/lms/sync/): registers this tab with the
 *   background and runs read-only syncs on request.
 * - "Open in LMS" (src/lms/openPage.ts): handles a #vlp= command on Home by
 *   clicking the real button of a course.
 *
 * Privacy: this script never reads password field values and never submits
 * anything on the LMS.
 */
import { defineContentScript } from 'wxt/utils/define-content-script';

import { installDarkTheme } from '@/lms/dark';
import { detectPage } from '@/lms/detect';
import { mountFloatingUi } from '@/lms/floating';
import { createHomeOverlay } from '@/lms/overlay';
import { runOpenPageCommand } from '@/lms/openPage';
import { initSyncClient } from '@/lms/sync/client';

export default defineContentScript({
  matches: ['https://vulms.vu.edu.pk/*'],
  runAt: 'document_start',

  async main(ctx) {
    if (!document.documentElement) return;

    // As early as possible (document_start) to avoid a flash of the bright page.
    const cleanupDark = installDarkTheme();

    ctx.onInvalidated(() => {
      cleanupDark(); // leave the page exactly as we found it
    });

    // Sync engine client: registers this tab with the background and answers
    // its commands. Strictly read-only; see src/lms/sync/.
    initSyncClient(ctx);

    const isHome = detectPage(location.pathname) === 'home';
    // A hash-only navigation (Home -> Home#vlp=…) does not reload the page,
    // so the command is handled on load AND on every later hashchange.
    void runOpenPageCommand().catch(() => undefined);
    window.addEventListener('hashchange', onHashChange);
    function onHashChange(): void {
      void runOpenPageCommand().catch(() => undefined);
    }
    ctx.onInvalidated(() => window.removeEventListener('hashchange', onHashChange));

    // Floating button (all pages) + Home overlay (Home.aspx only), after body.
    const mountUi = async (): Promise<void> => {
      const overlay = isHome ? await createHomeOverlay(ctx) : null;
      await mountFloatingUi(ctx, {
        allowOverlay: isHome,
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
