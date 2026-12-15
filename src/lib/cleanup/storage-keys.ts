/**
 * Every browser-storage key the cleanup queue writes. Clear Data removes all of them, on both
 * its paths; `useCleanupQueue` is the writer and a test binds this list to its literals.
 * Kept free of imports so the entry-chunk `useDataManagement` can use it.
 */
export const CLEANUP_LOCAL_STORAGE_KEYS = [
  'su-cleanup-notice-inapp-dismissed',
  'su-cleanup-notice-ios-dismissed',
  'su-cleanup-stopped-day',
  'su-cleanup-above-pace-day',
  'su-cleanup-ask-paused',
] as const;

export const CLEANUP_SESSION_STORAGE_KEYS = ['su-cleanup-return-resume'] as const;

export function clearCleanupStorageFlags(): void {
  try {
    for (const key of CLEANUP_LOCAL_STORAGE_KEYS) localStorage.removeItem(key);
    for (const key of CLEANUP_SESSION_STORAGE_KEYS) sessionStorage.removeItem(key);
  } catch {
    // storage may be unavailable (private browsing / restricted storage)
  }
}
