/**
 * Typed messages between the LMS content script and the background worker
 * (contract in core/sync/protocol.ts; this module is the content-script
 * side). All payloads are zod-validated before they are trusted.
 *
 * The sync itself runs in the content script (same origin, the student's own
 * session); the background coordinates runs and writes Dexie (the content
 * script's IndexedDB would be the PAGE's, never the extension's).
 */
import { browser } from 'wxt/browser';

import { SyncRequestMessageSchema, SYNC_REQUEST, type Ack } from '@/core/sync/protocol';

export { SYNC_REQUEST };
export type SyncRequestResult = 'sent' | 'no-listener-yet' | 'busy';

/**
 * Ask the background worker to run a full read-only sync. Strictly
 * read-only: this only asks the background to start; the content script
 * itself posts nothing on behalf of the UI (plan §5).
 */
export async function requestSync(): Promise<SyncRequestResult> {
  const message = { type: SYNC_REQUEST } as const;
  const parsed = SyncRequestMessageSchema.safeParse(message);
  if (!parsed.success) return 'no-listener-yet'; // unreachable; keeps the contract honest
  try {
    const response = await browser.runtime.sendMessage(parsed.data);
    if (response && typeof response === 'object' && 'started' in response) {
      return response.started ? 'sent' : 'busy';
    }
    return 'sent';
  } catch {
    // "Could not establish connection. Receiving end does not exist."
    return 'no-listener-yet';
  }
}

/** Fire-and-forget message to the background; errors are swallowed (logged). */
export async function notifyBackground(message: unknown): Promise<void> {
  try {
    await browser.runtime.sendMessage(message);
  } catch (err) {
    console.warn('[vlp] background unreachable for message', err);
  }
}

/** Ask the background to open (or focus) the LMS in a tab, for sign-in. */
export async function openLmsTab(): Promise<boolean> {
  try {
    const response = (await browser.runtime.sendMessage({ type: 'vlp/open-lms' })) as
      | { ok?: boolean }
      | undefined;
    return response?.ok === true;
  } catch {
    return false;
  }
}

export type { Ack };
