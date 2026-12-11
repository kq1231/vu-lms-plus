/**
 * Floating "VU LMS Plus" button + menu, rendered in a shadow root so the
 * LMS's own CSS cannot leak in (plan M5 d).
 *
 * Menu items:
 *  - Open dashboard: opens the extension's dashboard page in a new tab.
 *  - Dashboard view (Home.aspx only): full-page overlay of the dashboard
 *    (src/lms/overlay.ts).
 *  - Classic view: global, persisted kill switch for the skin.
 *  - Sync: asks the background to start a read-only sync (M3 engine) and
 *    shows live progress from the local engine events (src/lms/sync/client).
 *  - Capture page: dev builds only, dynamically imported so it is
 *    tree-shaken from production.
 */
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';

import floatingCss from './floating.css?inline';
import { dashboardUrl } from './urls';
import { requestSync } from './messages';
import { onSyncUiEvent } from './sync/client';
import { getClassicView, onClassicViewChange, setClassicView } from '@/settings/skin';

export interface FloatingUiOptions {
  /** Show the "Dashboard view" overlay item (Home.aspx only). */
  allowOverlay: boolean;
  /** Called when the user picks "Dashboard view" (Home overlay). */
  openOverlay: () => void;
}

export async function mountFloatingUi(
  ctx: ContentScriptContext,
  options: FloatingUiOptions,
): Promise<void> {
  // Set inside onMount; refreshes the Classic view label when the setting
  // changes from another tab.
  let refreshClassic: (() => Promise<void>) | undefined;

  const ui = await createShadowRootUi(ctx, {
    name: 'vlp-floating',
    position: 'inline',
    anchor: 'body',
    css: floatingCss,
    onMount(uiContainer) {
      const root = document.createElement('div');
      root.className = 'vlp-root';

      const panel = document.createElement('div');
      panel.className = 'vlp-panel';

      const classicState = document.createElement('span');
      classicState.className = 'vlp-state';

      const syncState = document.createElement('span');
      syncState.className = 'vlp-state';

      const title = document.createElement('div');
      title.className = 'vlp-title';
      title.textContent = 'VU LMS Plus — unofficial';
      panel.appendChild(title);

      const openDash = makeItem('Open dashboard');
      openDash.addEventListener('click', () => {
        window.open(dashboardUrl('#/today'), '_blank');
        closePanel();
      });
      panel.appendChild(openDash);

      if (options.allowOverlay) {
        const overlayItem = makeItem('Dashboard view', 'full page');
        overlayItem.addEventListener('click', () => {
          options.openOverlay();
          closePanel();
        });
        panel.appendChild(overlayItem);
      }

      const sep = document.createElement('div');
      sep.className = 'vlp-sep';
      panel.appendChild(sep);

      const classicItem = makeItem('Classic view', undefined, classicState);
      classicItem.addEventListener('click', async () => {
        const next = !(await getClassicView());
        await setClassicView(next);
        await refresh();
      });
      panel.appendChild(classicItem);

      const syncItem = makeItem('Sync', undefined, syncState);
      syncItem.addEventListener('click', async () => {
        syncItem.disabled = true;
        syncState.textContent = 'starting…';
        const result = await requestSync();
        if (result === 'no-listener-yet') {
          syncState.textContent = 'unavailable';
          syncItem.disabled = false;
        }
        // 'sent'/'busy': live updates arrive via onSyncUiEvent below.
      });
      panel.appendChild(syncItem);

      // Dev-only capture action: dynamically imported so the code (and its
      // download behavior) never ships in production builds.
      if (import.meta.env.DEV) {
        void import('./capture').then((capture) => capture.addCaptureMenuItem(panel));
      }

      const fab = document.createElement('button');
      fab.type = 'button';
      fab.className = 'vlp-fab';
      fab.title = 'VU LMS Plus — unofficial';
      fab.textContent = 'V+';
      fab.setAttribute('aria-label', 'VU LMS Plus menu');
      fab.addEventListener('click', () => panel.classList.toggle('vlp-open'));

      root.appendChild(panel);
      root.appendChild(fab);
      uiContainer.appendChild(root);

      async function refresh(): Promise<void> {
        const classic = await getClassicView();
        classicState.textContent = classic ? 'on' : 'off';
        classicState.classList.toggle('vlp-on', classic);
      }
      refreshClassic = refresh;
      void refresh();

      // Live sync progress/status for the menu item (engine runs in this tab).
      const unsubscribeSync = onSyncUiEvent((event) => {
        syncItem.disabled = event.status === 'running';
        switch (event.status) {
          case 'running': {
            const { current, total } = event.progress ?? { current: 0, total: 0 };
            syncState.textContent = total > 0 ? `syncing ${current}/${total}` : 'syncing…';
            break;
          }
          case 'done':
            syncState.textContent = 'done';
            break;
          case 'signin-required':
            syncState.textContent = 'sign in';
            break;
          case 'error':
            syncState.textContent = 'failed';
            break;
          default:
            syncState.textContent = '';
        }
      });
      ctx.onInvalidated(() => unsubscribeSync());

      function closePanel(): void {
        panel.classList.remove('vlp-open');
      }

      function makeItem(
        label: string,
        hint?: string,
        stateEl?: HTMLElement,
      ): HTMLButtonElement {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'vlp-item';
        const text = document.createElement('span');
        text.textContent = hint ? `${label} (${hint})` : label;
        item.appendChild(text);
        if (stateEl) item.appendChild(stateEl);
        return item;
      }

      return root;
    },
  });

  ui.mount();

  // Keep the Classic view label in sync when toggled from another tab.
  const unsubscribe = onClassicViewChange(() => {
    void refreshClassic?.();
  });
  ctx.onInvalidated(() => unsubscribe());
}
