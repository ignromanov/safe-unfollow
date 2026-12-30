/**
 * Every browser-storage key the cleanup queue writes. Clear Data removes all of them, on both
 * its paths; `useCleanupQueue` is the writer and imports these names.
 * Kept free of imports so the lazy clear chunk and the hook share one list.
 */
export const INAPP_NOTICE_DISMISSED_KEY = 'su-cleanup-notice-inapp-dismissed';
export const IOS_NOTICE_DISMISSED_KEY = 'su-cleanup-notice-ios-dismissed';
export const STOPPED_DAY_KEY = 'su-cleanup-stopped-day';
export const ABOVE_PACE_DAY_KEY = 'su-cleanup-above-pace-day';
export const ASK_PAUSED_KEY = 'su-cleanup-ask-paused';
/** sessionStorage: the open return question, kept across the checkout redirect. */
export const RETURN_RESUME_KEY = 'su-cleanup-return-resume';
/** sessionStorage: the id of the ready-made list the queue goes through. */
export const CLEANUP_LIST_KEY = 'su-cleanup-list';

export const CLEANUP_LOCAL_STORAGE_KEYS = [
  INAPP_NOTICE_DISMISSED_KEY,
  IOS_NOTICE_DISMISSED_KEY,
  STOPPED_DAY_KEY,
  ABOVE_PACE_DAY_KEY,
  ASK_PAUSED_KEY,
] as const;

export const CLEANUP_SESSION_STORAGE_KEYS = [RETURN_RESUME_KEY, CLEANUP_LIST_KEY] as const;

type StorageKind = 'localStorage' | 'sessionStorage';

/** Reads one item; null when absent or when the browser refuses storage. */
export function readStorageItem(key: string, kind: StorageKind = 'localStorage'): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window[kind].getItem(key);
  } catch {
    return null;
  }
}

/** Writes one item; a refusal keeps the state in memory for this page only. */
export function writeStorageItem(
  key: string,
  value: string,
  kind: StorageKind = 'localStorage'
): void {
  if (typeof window === 'undefined') return;
  try {
    window[kind].setItem(key, value);
  } catch {
    // Storage refused: nothing to persist.
  }
}

export function removeStorageItem(key: string, kind: StorageKind = 'localStorage'): void {
  if (typeof window === 'undefined') return;
  try {
    window[kind].removeItem(key);
  } catch {
    // Storage refused: nothing stored.
  }
}

export function clearCleanupStorageFlags(): void {
  try {
    for (const key of CLEANUP_LOCAL_STORAGE_KEYS) localStorage.removeItem(key);
    for (const key of CLEANUP_SESSION_STORAGE_KEYS) sessionStorage.removeItem(key);
  } catch {
    // storage may be unavailable (private browsing / restricted storage)
  }
}
