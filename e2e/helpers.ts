/**
 * Shared bootstrap for e2e tests that load the built extension into headed
 * Chromium (extensions require a headed persistent context).
 */
import { chromium, type BrowserContext, type Page } from 'playwright';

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
      syncPrefs: { intervalMinutes: 0, syncOnOpen: false },
    };
    const writes: Record<string, unknown> = { settings };
    if (storage.classicView !== undefined) writes.classicView = storage.classicView;
    return chromeApi.storage.local.set(writes);
    /* eslint-enable @typescript-eslint/no-explicit-any */
  }, storage);
  await page.close();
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
