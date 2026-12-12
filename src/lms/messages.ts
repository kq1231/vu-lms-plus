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

/**
 * Ask the background worker to run a full read-only sync. Strictly
 * read-only: this only asks the background to start; the content script
 * itself posts nothing on behalf of the UI (plan §5). Progress arrives
 * through the persisted sync state (onStoredSyncState), not the reply.
 */
export async function requestSync(): Promise<{ sent: boolean; reason?: string }> {
  const message = SyncRequestMessageSchema.safeParse({ type: SYNC_REQUEST } as const);
  // Unreachable; keeps the contract honest.
  if (!message.success) return { sent: false, reason: 'The sync request was malformed.' };
  try {
    const response = (await browser.runtime.sendMessage(message.data)) as { started?: boolean; reason?: string } | undefined;
    if (response?.started === true) return { sent: true };
    return { sent: false, reason: response?.reason ?? 'The background worker did not answer.' };
  } catch {
    // "Could not establish connection. Receiving end does not exist."
    return { sent: false, reason: 'The background worker did not answer.' };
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
