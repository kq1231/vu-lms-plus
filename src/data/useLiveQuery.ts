/**
 * Reactive database reads for the dashboard: Dexie's liveQuery wrapped for
 * React's useSyncExternalStore. Returns undefined until the first result
 * arrives, then re-renders on every table change that affects the query.
 */
import { liveQuery } from 'dexie';
import { useCallback, useRef, useSyncExternalStore } from 'react';

export function useLiveQuery<T>(querier: () => Promise<T> | T): T | undefined {
  // The latest value lives in a ref so getSnapshot stays stable between renders.
  const cache = useRef<{ has: boolean; value: T | undefined }>({ has: false, value: undefined });
  // Always query with the newest querier without resubscribing on every render.
  const querierRef = useRef(querier);
  querierRef.current = querier;

  const subscribe = useCallback((onChange: () => void) => {
    const observable = liveQuery(() => querierRef.current()).subscribe({
      next: (value) => {
        cache.current = { has: true, value };
        onChange();
      },
      error: (error: unknown) => console.warn('[vlp] query failed', error),
    });
    return () => observable.unsubscribe();
  }, []);

  const getSnapshot = useCallback(() => {
    const { has, value } = cache.current;
    return has ? value : undefined;
  }, []);

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
