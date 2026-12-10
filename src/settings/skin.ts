/**
 * Skin preferences for the LMS content script (M5).
 *
 * Kept as a separate tiny store instead of extending the main `settings`
 * record in src/core/schemas.ts: src/core is owned by the parser milestone
 * (concurrent work) and the content script only needs two small values.
 * Everything here is zod-validated on read and write, like every external
 * input (plan §9). If this grows, migrate into the main Settings record in
 * the dashboard's Settings view.
 */
import { z } from 'zod';
import { browser } from 'wxt/browser';

const CLASSIC_VIEW_KEY = 'classicView';

const ClassicViewSchema = z.boolean();

/**
 * `true` = show the original LMS ("Classic view", skin off).
 * `false` = skin on (default). Never defaults to true anywhere.
 */
export async function getClassicView(): Promise<boolean> {
  try {
    const stored = await browser.storage.local.get(CLASSIC_VIEW_KEY);
    const parsed = ClassicViewSchema.safeParse(stored[CLASSIC_VIEW_KEY]);
    return parsed.success ? parsed.data : false;
  } catch {
    return false;
  }
}

export async function setClassicView(value: boolean): Promise<void> {
  const parsed = ClassicViewSchema.safeParse(value);
  if (!parsed.success) throw new Error('Invalid classicView value');
  await browser.storage.local.set({ [CLASSIC_VIEW_KEY]: parsed.data });
}

/** Subscribe to Classic view changes from any tab; returns an unsubscribe fn. */
export function onClassicViewChange(cb: (classic: boolean) => void): () => void {
  const listener = (
    changes: Record<string, { newValue?: unknown }>,
    area: string,
  ): void => {
    if (area !== 'local' || !(CLASSIC_VIEW_KEY in changes)) return;
    const parsed = ClassicViewSchema.safeParse(changes[CLASSIC_VIEW_KEY]?.newValue);
    if (parsed.success) cb(parsed.data);
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}

/**
 * The skin follows the dashboard's theme setting, which already lives in the
 * `settings` storage record (src/settings/useSettings.ts, validated by
 * src/core/schemas.ts). Read just the theme field here so the content script
 * does not pull React or the whole Settings type in.
 */
const SETTINGS_KEY = 'settings';

const StoredSettingsSchema = z.object({
  theme: z.enum(['dark', 'light']).optional(),
});

export type SkinTheme = 'dark' | 'light';

export async function getTheme(): Promise<SkinTheme> {
  try {
    const stored = await browser.storage.local.get(SETTINGS_KEY);
    const parsed = StoredSettingsSchema.safeParse(stored[SETTINGS_KEY]);
    return parsed.success ? (parsed.data.theme ?? 'dark') : 'dark';
  } catch {
    return 'dark';
  }
}

/** Subscribe to dashboard theme changes from any tab; returns an unsubscribe fn. */
export function onThemeChange(cb: (theme: SkinTheme) => void): () => void {
  const listener = (
    changes: Record<string, { newValue?: unknown }>,
    area: string,
  ): void => {
    if (area !== 'local' || !(SETTINGS_KEY in changes)) return;
    const parsed = StoredSettingsSchema.safeParse(changes[SETTINGS_KEY]?.newValue);
    if (parsed.success) cb(parsed.data.theme ?? 'dark');
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}
