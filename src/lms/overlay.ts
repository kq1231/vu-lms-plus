/**
 * Home overlay (M5 e): on Home.aspx, show the dashboard extension page in a
 * full-size iframe. The real page stays loaded underneath; "Classic view"
 * drops back to it. Failure mode is harmless: if the iframe does not load
 * (e.g. the resource is not accessible), an error card appears with a button
 * that returns to the real page — the LMS itself is never touched.
 *
 * UNVERIFIED on the live site (requires dashboard.html to be a web accessible
 * resource for vulms.vu.edu.pk; see wxt.config.ts). Verified against locally
 * served fixtures in e2e/skin.test.ts.
 */
import { browser } from 'wxt/browser';
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';

import overlayCss from './overlay.css?inline';
import { dashboardUrl } from './urls';

/** How long to wait for the extension iframe before showing the fallback. */
const IFRAME_TIMEOUT_MS = 10_000;

export interface HomeOverlay {
  open(): void;
  close(): void;
  isOpen(): boolean;
}

export async function createHomeOverlay(ctx: ContentScriptContext): Promise<HomeOverlay> {
  let frame: HTMLIFrameElement | null = null;
  let rootEl: HTMLElement | null = null;
  let timeout: ReturnType<typeof setTimeout> | null = null;

  const ui = await createShadowRootUi(ctx, {
    name: 'vlp-overlay',
    position: 'inline',
    anchor: 'body',
    // Same bundled JetBrains Mono as the floating menu, from the extension.
    css: overlayCss.replace('__VLP_FONT_URL__', (browser.runtime.getURL as unknown as (path: string) => string)('fonts/jetbrains-mono.woff2')),
    onMount(uiContainer) {
      const root = document.createElement('div');
      root.className = 'vlp-overlay';
      root.setAttribute('role', 'dialog');
      root.setAttribute('aria-label', 'VU LMS Plus dashboard view');

      const bar = document.createElement('div');
      bar.className = 'vlp-overlay__bar';

      const title = document.createElement('span');
      title.className = 'vlp-overlay__title';
      title.textContent = 'VU LMS Plus — Dashboard (unofficial)';

      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'vlp-overlay__close';
      close.textContent = 'Classic view';
      close.addEventListener('click', () => overlay.close());

      bar.appendChild(title);
      bar.appendChild(close);

      frame = document.createElement('iframe');
      frame.className = 'vlp-overlay__frame';
      frame.title = 'VU LMS Plus dashboard';
      frame.addEventListener('load', () => {
        if (timeout) clearTimeout(timeout);
      });

      const error = document.createElement('div');
      error.className = 'vlp-overlay__error';
      const errorBox = document.createElement('div');
      errorBox.style.maxWidth = '420px';
      const errorText = document.createElement('p');
      errorText.textContent =
        'The dashboard could not be embedded here. The real LMS page is still loaded underneath.';
      const errorClose = document.createElement('button');
      errorClose.type = 'button';
      errorClose.className = 'vlp-overlay__close';
      errorClose.textContent = 'Back to classic view';
      errorClose.addEventListener('click', () => overlay.close());
      errorBox.appendChild(errorText);
      errorBox.appendChild(errorClose);
      error.appendChild(errorBox);

      root.appendChild(bar);
      root.appendChild(frame);
      root.appendChild(error);
      uiContainer.appendChild(root);
      rootEl = root;
      return root;
    },
  });

  const overlay: HomeOverlay = {
    open() {
      if (this.isOpen()) return;
      if (timeout) clearTimeout(timeout);
      // mount() rebuilds the shadow contents (fresh frame + error states).
      ui.mount();
      if (frame) frame.src = dashboardUrl('#/dashboard');
      timeout = setTimeout(() => {
        // Harmless fallback: the dashboard iframe did not load; tell the user
        // and keep the real page usable underneath.
        rootEl?.classList.add('vlp-iframe-failed');
      }, IFRAME_TIMEOUT_MS);
    },
    close() {
      if (timeout) clearTimeout(timeout);
      ui.remove();
      frame = null;
      rootEl = null;
    },
    isOpen() {
      return rootEl != null && rootEl.isConnected;
    },
  };

  ctx.onInvalidated(() => {
    if (timeout) clearTimeout(timeout);
    frame = null;
    rootEl = null;
  });
  return overlay;
}
