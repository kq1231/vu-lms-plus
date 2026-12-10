/**
 * Content script for the VU LMS (and localhost fixtures in dev tests later).
 * M0 scope: nothing visual yet — only the dev-only "Capture page" button that
 * downloads the current page's HTML into fixtures/raw/.
 */
import { defineContentScript } from 'wxt/utils/define-content-script';

export default defineContentScript({
  matches: ['https://vulms.vu.edu.pk/*', 'http://localhost/*'],
  runAt: 'document_idle',

  main(ctx) {
    // Capture button is dev-only: build it only when the extension is running
    // unpacked in development (WXT sets this via the manifest at build time).
    if (!import.meta.env.DEV) return;

    const btn = document.createElement('button');
    btn.id = 'vlp-capture-btn';
    btn.textContent = 'Capture page';
    btn.style.cssText = [
      'position:fixed', 'bottom:16px', 'right:16px', 'z-index:2147483647',
      'padding:8px 14px', 'border-radius:8px', 'border:none',
      'background:#18181b', 'color:#fafafa', 'font:600 13px system-ui',
      'cursor:pointer', 'box-shadow:0 2px 8px rgba(0,0,0,.35)',
    ].join(';');

    btn.addEventListener('click', () => {
      const html = document.documentElement.outerHTML;
      const url = new URL(location.href);
      const slug = (url.pathname.replace(/[^a-z0-9]+/gi, '_') || 'page').slice(0, 60);
      const blob = new Blob([html], { type: 'text/html' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${slug}.html`;
      a.click();
      URL.revokeObjectURL(a.href);
      btn.textContent = 'Saved ✓';
      setTimeout(() => (btn.textContent = 'Capture page'), 1500);
    });

    document.documentElement.appendChild(btn);
    ctx.onInvalidated(() => btn.remove());
  },
});
