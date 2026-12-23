import { forgetReaderActed } from '@/lib/results/reader-acted';
import { useAppStore } from '@/lib/store';
import { useCallback } from 'react';

/**
 * The databases the schemas open (`DB_CONFIG.name` in indexeddb-schema.ts and
 * `MARKS_DATABASE` in marks-db.ts), written out: importing those modules here
 * would pull them into the entry chunk. The test binds both constants.
 */
export const USER_DATABASE = 'instagram-tracker-v2';
export const MARKS_DATABASE = 'safeunfollow-marks-v1';

/**
 * Deletes one database with nothing but the browser's API, for when the lazy clear
 * chunk did not load. Resolves false when another connection holds the database open
 * (`blocked`) — the delete would wait on it indefinitely — or when the browser refuses.
 */
function deleteDatabaseByName(name: string): Promise<boolean> {
  return new Promise(resolve => {
    try {
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = () => resolve(true);
      request.onerror = () => resolve(false);
      request.onblocked = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function deleteUserDatabases(): Promise<boolean> {
  const [userDeleted, marksDeleted] = await Promise.all([
    deleteDatabaseByName(USER_DATABASE),
    deleteDatabaseByName(MARKS_DATABASE),
  ]);
  return userDeleted && marksDeleted;
}

/**
 * Offline fallback for the cleanup queue's storage flags. Matches by prefix so the entry chunk
 * carries no copy of the key list (`lib/cleanup/storage-keys.ts`, which stays lazy).
 */
function clearCleanupFlagsByPrefix(): void {
  try {
    for (const storage of [localStorage, sessionStorage]) {
      for (let i = storage.length - 1; i >= 0; i--) {
        const key = storage.key(i);
        if (key?.startsWith('su-cleanup-')) storage.removeItem(key);
      }
    }
  } catch {
    // storage may be unavailable (private browsing / restricted storage)
  }
}

/** Empties IndexedDB; true only when both the export and cleanup marks are gone from it. */
async function clearUserDatabase(): Promise<boolean> {
  try {
    // Lazy so pages that never touch user data do not pull indexeddb-service,
    // marks-db, and fastbitset into the initial bundle.
    const { clearIndexedDBCache } = await import('@/lib/indexeddb/clear-cache');
    await clearIndexedDBCache();
    return true;
  } catch (error) {
    // Offline, or a hash rotated by a deploy: the chunk is gone, the data is not.
    console.error('[IndexedDB] Failed to clear cache, deleting the database instead:', error);
    clearCleanupFlagsByPrefix();
    return deleteUserDatabases();
  }
}

export function useDataManagement() {
  const clearData = useAppStore(s => s.clearData);
  const setUploadInfo = useAppStore(s => s.setUploadInfo);

  /**
   * Resolves whether the export was deleted. IndexedDB goes first and the store only after
   * it: a store that says "no data" while IndexedDB still holds the export is the false
   * confirmation velum-cdpo ruled out (decision 2026-12-01, a delete that can fail must say so).
   */
  const handleClearData = useCallback(async (): Promise<boolean> => {
    const deleted = await clearUserDatabase();

    // Remove legacy cross-session upload marker if present, preserving umami-opt-out
    try {
      localStorage.removeItem('analytics_last_upload');
    } catch {
      // localStorage may be unavailable (private browsing / restricted storage)
    }

    if (!deleted) return false;

    forgetReaderActed();
    clearData();
    setUploadInfo({
      currentFileName: null,
      uploadStatus: 'idle',
      uploadError: null,
      fileSize: undefined,
      uploadDate: undefined,
    });
    return true;
  }, [clearData, setUploadInfo]);

  return {
    handleClearData,
  };
}
