/**
 * Typed messages between the LMS content script and the background worker.
 * M5 defines the contract only — the sync engine that answers these is M3.
 */
import { z } from 'zod';
import { browser } from 'wxt/browser';

/** Ask the background worker to run a full read-only sync. */
export const VLP_SYNC_REQUEST = 'vlp/sync-request';

export const SyncRequestMessageSchema = z.object({
  type: z.literal(VLP_SYNC_REQUEST),
});
export type SyncRequestMessage = z.infer<typeof SyncRequestMessageSchema>;

export type SyncRequestResult = 'sent' | 'no-listener-yet';

/**
 * Fire a sync request. Strictly read-only: this only asks the background to
 * start; the content script never posts to the LMS itself (plan §5).
 *
 * TODO(M3): the background sync engine (milestone M3) listens for
 * `VLP_SYNC_REQUEST` and reports per-course progress. Until then no listener
 * exists and this resolves to 'no-listener-yet'; the UI says so.
 */
export async function requestSync(): Promise<SyncRequestResult> {
  const message: SyncRequestMessage = { type: VLP_SYNC_REQUEST };
  const parsed = SyncRequestMessageSchema.safeParse(message);
  if (!parsed.success) return 'no-listener-yet'; // unreachable; keeps the contract honest
  try {
    await browser.runtime.sendMessage(parsed.data);
    return 'sent';
  } catch {
    // "Could not establish connection. Receiving end does not exist."
    return 'no-listener-yet';
  }
}
