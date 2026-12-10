/**
 * Dev-only "Capture page" action (M0 tool, reused by the M5 floating panel).
 *
 * This module is loaded exclusively through a dynamic import guarded by
 * `import.meta.env.DEV` (see src/lms/floating.ts), so production builds never
 * download or include it.
 */

/** Download the current page's HTML into the browser's download folder. */
export function capturePage(button: HTMLButtonElement): void {
  const html = document.documentElement.outerHTML;
  const url = new URL(location.href);
  const slug = (url.pathname.replace(/[^a-z0-9]+/gi, '_') || 'page').slice(0, 60);
  const blob = new Blob([html], { type: 'text/html' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${slug}.html`;
  a.click();
  URL.revokeObjectURL(a.href);
  button.textContent = 'Saved ✓';
  setTimeout(() => (button.textContent = 'Capture page'), 1500);
}

/** Add the "Capture page" item to the floating panel (dev builds only). */
export function addCaptureMenuItem(panel: HTMLElement): void {
  const item = document.createElement('button');
  item.className = 'vlp-item';
  item.type = 'button';
  item.textContent = 'Capture page';
  item.title = 'Dev only: download this page as a fixture capture';
  item.addEventListener('click', () => capturePage(item));
  panel.appendChild(item);
}
