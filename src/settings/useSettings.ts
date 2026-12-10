/**
 * Settings store: a tiny typed pub/sub wrapper over browser.storage.local
 * with zod validation on every read/write (see DECISIONS.md 2026-12-10:
 * zustand considered overkill for one settings record).
 */
import { browser } from 'wxt/browser';
import { useSyncExternalStore } from 'react';

import {
  DEFAULT_SETTINGS,
  SettingsSchema,
  parseSafely,
  type Settings,
} from '@/core/schemas';

const STORAGE_KEY = 'settings';

let current: Settings = { ...DEFAULT_SETTINGS };
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

/** Load settings from storage once; validates with zod, falls back to defaults. */
export async function initSettings(): Promise<Settings> {
  if (loaded) return current;
  loaded = true;
  try {
    const stored = await browser.storage.local.get(STORAGE_KEY);
    const parsed = parseSafely(SettingsSchema, stored[STORAGE_KEY]);
    if (parsed) current = parsed;
  } catch {
    // Storage unavailable (e.g. plain web page in tests): keep defaults.
  }
  emit();
  return current;
}

/** Merge-patch a partial settings object; validates before persisting. */
export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const candidate = SettingsSchema.safeParse({ ...current, ...patch });
  if (!candidate.success) throw new Error(`Invalid settings: ${candidate.error.message}`);
  current = candidate.data;
  loaded = true;
  await browser.storage.local.set({ [STORAGE_KEY]: current });
  emit();
  return current;
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  // Kick off the async load on first subscription.
  if (!loaded) void initSettings();
  return () => listeners.delete(fn);
}

/** React hook: `useSettings()` returns the whole settings object. */
export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, () => current);
}

/** Selector hook used by UI atoms (e.g. the Sonner toaster theme). */
export function useSettingsTheme<T>(selector: (s: Settings) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(current),
    () => selector(DEFAULT_SETTINGS),
  );
}
