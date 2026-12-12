/**
 * Persisted sync state + pending-sync flag (M3 d): the background is a
 * stateless MV3 service worker, so every transition goes through the pure
 * reducer in core/sync/status and is written straight to storage. The UI
 * reads the same keys via storage.onChanged.
 */
import { browser } from 'wxt/browser';

import { anyLmsTabSyncing } from './ipc';

import {
  IDLE_STATE,
  reduceSyncEvent,
  isStaleRunning,
  SyncEventSchema,
  SyncStateSchema,
  type SyncEvent,
  type SyncState,
} from '@/core/sync/status';

const STATE_KEY = 'syncState';
const PENDING_KEY = 'pendingSync';

export interface PendingSync {
  reason: 'manual' | 'auto';
  at: string;
}

export async function getSyncState(): Promise<SyncState> {
  try {
    const stored = await browser.storage.local.get(STATE_KEY);
    const parsed = SyncStateSchema.safeParse(stored[STATE_KEY]);
    if (parsed.success) return parsed.data;
  } catch {
    // fall through to idle
  }
  return IDLE_STATE;
}

/** Apply one event through the reducer and persist the new state. */
export async function applySyncEvent(event: SyncEvent): Promise<SyncState> {
  const parsed = SyncEventSchema.parse(event);
  const next = reduceSyncEvent(await getSyncState(), parsed);
  await browser.storage.local.set({ [STATE_KEY]: next });
  return next;
}

/** Replace the whole state (validated); used by reset paths. */
export async function setSyncState(state: SyncState): Promise<void> {
  await browser.storage.local.set({ [STATE_KEY]: SyncStateSchema.parse(state) });
}

/**
 * May a NEW run start? A run may start when none is active, or when the
 * active one is dead: stale, or no LMS tab reports running it (the tab was
 * closed or reloaded mid-run, so no `finished` ever arrived).
 */
export async function canStartSync(
  now: Date,
  anyTabSyncing: () => Promise<boolean | null> = anyLmsTabSyncing,
): Promise<{ ok: boolean; reason?: string }> {
  const state = await getSyncState();
  if (state.status !== 'running') return { ok: true };
  if (!isStaleRunning(state, now) && (await anyTabSyncing()) === true) {
    return { ok: false, reason: 'A sync is already running. Its progress is shown on this page.' };
  }
  return { ok: true };
}

export async function getPendingSync(): Promise<PendingSync | null> {
  try {
    const stored = await browser.storage.local.get(PENDING_KEY);
    const raw = stored[PENDING_KEY];
    if (
      raw &&
      typeof raw === 'object' &&
      ((raw as PendingSync).reason === 'manual' || (raw as PendingSync).reason === 'auto')
    ) {
      return raw as PendingSync;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function setPendingSync(pending: PendingSync | null): Promise<void> {
  if (pending === null) {
    await browser.storage.local.remove(PENDING_KEY);
  } else {
    await browser.storage.local.set({ [PENDING_KEY]: pending });
  }
}
