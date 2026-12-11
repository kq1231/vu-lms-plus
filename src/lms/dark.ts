/**
 * Dark theme for the real LMS pages (KEEP 7). No LMS element is restyled or
 * hidden: the whole page is inverted with a CSS filter and media is inverted
 * back, so images, videos and iframes keep their colours. On/off lives in the
 * main settings record (`lmsDark`, toggled from the dashboard).
 *
 * Known limit of this technique (as specified): `filter` on <html> becomes
 * the containing block for `position: fixed` elements, so a fixed header
 * scrolls away with the page. Login fields and buttons are untouched.
 */
import { browser } from 'wxt/browser';

import { DEFAULT_SETTINGS, SettingsSchema } from '@/core/schemas';

export const DARK_CLASS = 'vlp-dark';
/** Elements whose own pixels must be inverted back. */
export const REINVERT_CLASS = 'vlp-reinv';
/**
 * Set on <html> while the dark theme is on. Shadow-root UI (floating menu,
 * overlay) cannot be reached by DARK_CSS, so their own styles read this
 * inherited custom property to invert themselves back.
 */
export const REINVERT_VAR = '--vlp-reinvert';
export const REINVERT_FILTER = 'invert(1) hue-rotate(180deg)';
const STYLE_ID = 'vlp-dark-style';
const SETTINGS_KEY = 'settings';

const DARK_CSS = `
html.${DARK_CLASS} { filter: invert(1) hue-rotate(180deg); background: #18181b; }
html.${DARK_CLASS} img, html.${DARK_CLASS} video, html.${DARK_CLASS} canvas,
html.${DARK_CLASS} iframe, html.${DARK_CLASS} embed, html.${DARK_CLASS} object,
html.${DARK_CLASS} .${REINVERT_CLASS} { filter: invert(1) hue-rotate(180deg); }
`;

async function validSettings(): Promise<Record<string, unknown>> {
  try {
    const stored = await browser.storage.local.get(SETTINGS_KEY);
    const parsed = SettingsSchema.safeParse(stored[SETTINGS_KEY]);
    return parsed.success ? (parsed.data as Record<string, unknown>) : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function getLmsDark(): Promise<boolean> {
  return (await validSettings())['lmsDark'] === true;
}

/** Set `lmsDark` inside the settings record (other settings are preserved). */
export async function setLmsDark(value: boolean): Promise<void> {
  await browser.storage.local.set({ [SETTINGS_KEY]: { ...(await validSettings()), lmsDark: value } });
}

/** Notify when `lmsDark` changes (from the dashboard or the floating panel). */
export function onLmsDarkChange(listener: (value: boolean) => void): () => void {
  const handler = (changes: Record<string, { newValue?: unknown }>, area: string): void => {
    if (area !== 'local' || !('settings' in changes)) return;
    const parsed = SettingsSchema.safeParse(changes['settings']?.newValue);
    if (parsed.success) listener(parsed.data.lmsDark);
  };
  browser.storage.onChanged.addListener(handler);
  return () => browser.storage.onChanged.removeListener(handler);
}

/** Mark elements that paint an image through CSS (avatars, icon backgrounds). */
export function markBackgroundImages(root: ParentNode = document): number {
  let marked = 0;
  for (const el of root.querySelectorAll<HTMLElement>('*')) {
    if (el.classList.contains(REINVERT_CLASS)) continue;
    if (getComputedStyle(el).backgroundImage !== 'none') {
      el.classList.add(REINVERT_CLASS);
      marked += 1;
    }
  }
  return marked;
}

/**
 * Install the theme on this page: inject the style, apply the saved setting
 * and keep it in sync. Returns a cleanup that leaves the page as found.
 */
export function installDarkTheme(): () => void {
  const root = document.documentElement;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = DARK_CSS;
  root.appendChild(style);

  let enabled = true;
  const apply = (value: boolean): void => {
    enabled = value;
    root.classList.toggle(DARK_CLASS, value);
    if (value) root.style.setProperty(REINVERT_VAR, REINVERT_FILTER);
    else root.style.removeProperty(REINVERT_VAR);
  };
  // Assume dark until the stored setting arrives, to avoid a bright flash.
  apply(true);
  void getLmsDark().then(apply);
  const unsubscribe = onLmsDarkChange(apply);

  const timers: number[] = [];
  const scan = (): void => {
    if (enabled) markBackgroundImages();
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scan, { once: true });
  } else {
    scan();
  }
  // Late-loading images and dynamically inserted panels.
  for (const delay of [2000, 6000]) timers.push(window.setTimeout(scan, delay));

  return () => {
    for (const timer of timers) window.clearTimeout(timer);
    unsubscribe();
    style.remove();
    root.classList.remove(DARK_CLASS);
    root.style.removeProperty(REINVERT_VAR);
  };
}
