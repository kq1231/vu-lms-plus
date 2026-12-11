/**
 * Shared bootstrap for e2e tests that load the built extension into headed
 * Chromium (extensions require a headed persistent context).
 */
import { chromium, type BrowserContext, type Page } from 'playwright';
import { DEFAULT_SETTINGS } from '../src/core/schemas';

export interface ExtensionSession {
  context: BrowserContext;
  extensionOrigin: string;
  /** Close the context. */
  close(): Promise<void>;
}

/** Load the extension from `extensionPath` and resolve its extension id. */
export async function launchWithExtension(extensionPath: string): Promise<ExtensionSession> {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: false,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
    ],
  });
  // HARD RULE: tests never reach the real LMS. Any request to it is aborted.
  await context.route(/^https?:\/\/vulms\.vu\.edu\.pk\/?.*/, (route) => route.abort());
  // No background service worker exists yet (M3 adds one), so discover the
  // extension ID from chrome://extensions.
  const manager = await context.newPage();
  await manager.goto('chrome://extensions/');
  const id: string | undefined = await manager.evaluate(async () => {
    const el = document.querySelector('extensions-manager');
    const items = el?.shadowRoot
      ?.querySelector('extensions-item-list')
      ?.shadowRoot?.querySelectorAll('extensions-item');
    return items?.[0]?.id;
  });
  await manager.close();
  if (!id) throw new Error('Extension id not found on chrome://extensions');
  return {
    context,
    extensionOrigin: `chrome-extension://${id}`,
    close: () => context.close(),
  };
}

/**
 * Extension-page bridge: extension pages can use chrome.storage directly, so
 * tests set skin-relevant storage there before navigating to LMS fixtures.
 */
export interface SkinStorage {
  classicView?: boolean;
  theme?: 'dark' | 'light';
}

export async function setSkinStorage(
  session: ExtensionSession,
  storage: SkinStorage,
): Promise<void> {
  const page: Page = await session.context.newPage();
  await page.goto(`${session.extensionOrigin}/dashboard.html#/settings`);
  await page.evaluate((storage) => {
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const chromeApi = (window as any).chrome;
    const settings = {
      semesterStart: '',
      theme: storage.theme ?? 'dark',
      courseOverrides: {},
      llm: { provider: '', baseUrl: '', model: '', apiKey: '' },
      syncPrefs: { intervalMinutes: 180, syncOnOpen: false, requestDelayMs: 350 },
    };
    const writes: Record<string, unknown> = { settings };
    if (storage.classicView !== undefined) writes.classicView = storage.classicView;
    return chromeApi.storage.local.set(writes);
    /* eslint-enable @typescript-eslint/no-explicit-any */
  }, storage);
  await page.close();
}

/** Write a partial `settings` record (merged over what is stored). */
export async function writeSettings(
  session: ExtensionSession,
  patch: Record<string, unknown>,
): Promise<void> {
  const page: Page = await session.context.newPage();
  await page.goto(`${session.extensionOrigin}/dashboard.html#/today`);
  await page.evaluate(([patch, defaults]) => {
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const chromeApi = (window as any).chrome;
    return chromeApi.storage.local.get('settings').then((stored: Record<string, unknown>) => {
      // Settings are only persisted after the first change: merge over defaults.
      const base = (stored['settings'] as object | undefined) ?? defaults;
      const merged = { ...base, ...patch };
      return chromeApi.storage.local.set({ settings: merged });
    });
    /* eslint-enable @typescript-eslint/no-explicit-any */
  }, [patch, DEFAULT_SETTINGS] as const);
  await page.close();
}

/** Read a raw storage key through an extension page. */
export async function readStorage(session: ExtensionSession, key: string): Promise<unknown> {
  const page: Page = await session.context.newPage();
  await page.goto(`${session.extensionOrigin}/dashboard.html#/today`);
  const value = await page.evaluate((key) => {
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const chromeApi = (window as any).chrome;
    return chromeApi.storage.local.get(key).then((stored: Record<string, unknown>) => stored[key]);
    /* eslint-enable @typescript-eslint/no-explicit-any */
  }, key);
  await page.close();
  return value;
}

/** Read the toolbar badge through the background service worker. */
export async function readBadge(session: ExtensionSession): Promise<{ text: string; color: string }> {
  const worker = session.context.serviceWorkers().at(-1);
  if (!worker) throw new Error('no background service worker found');
  return worker.evaluate(async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const chromeApi = (globalThis as any).chrome;
    const text = await chromeApi.action.getBadgeText({});
    const color = await chromeApi.action.getBadgeBackgroundColor({});
    return { text, color: color?.color ?? '' };
  });
}

export async function htmlClasses(page: Page): Promise<string> {
  return page.evaluate(() => document.documentElement.className);
}

/** Click the floating button's FAB inside its shadow root. */
export async function clickFab(page: Page): Promise<void> {
  await page.evaluate(() => {
    const fab = document
      .querySelector('vlp-floating')
      ?.shadowRoot?.querySelector<HTMLButtonElement>('.vlp-fab');
    if (!fab) throw new Error('floating button not found');
    fab.click();
  });
}

/** Click a floating-menu item by its label text. */
export async function clickMenuItem(page: Page, label: string): Promise<void> {
  await page.evaluate((label) => {
    const items = document
      .querySelector('vlp-floating')
      ?.shadowRoot?.querySelectorAll<HTMLButtonElement>('button.vlp-item');
    for (const el of items ?? []) {
      if (el.textContent?.includes(label)) {
        el.click();
        return;
      }
    }
    throw new Error(`menu item not found: ${label}`);
  }, label);
}
