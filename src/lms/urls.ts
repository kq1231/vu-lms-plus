/** Shared URL helpers for extension pages used from the content script. */
import { browser } from 'wxt/browser';

/** dashboard.html must be listed in web_accessible_resources (wxt.config.ts). */
export function dashboardUrl(hash = '#/dashboard'): string {
  return browser.runtime.getURL('/dashboard.html') + hash;
}
