import { useAppStore } from '@/lib/store';
import { useCallback } from 'react';

/**
 * The database the schema opens (`DB_CONFIG.name` in indexeddb-schema.ts), written out:
 * importing the schema here would pull it into the entry chunk. The test binds the two.
 */
export const USER_DATABASE = 'instagram-tracker-v2';

/**
 * Deletes the whole database with nothing but the browser's API, for when the lazy clear
 * chunk did not load. Resolves false when another connection holds the database open
 * (`blocked`) — the delete would wait on it indefinitely — or when the browser refuses.
 */
function deleteUserDatabase(): Promise<boolean> {
  return new Promise(resolve => {
    try {
      const request = indexedDB.deleteDatabase(USER_DATABASE);
      request.onsuccess = () => resolve(true);
      request.onerror = () => resolve(false);
      request.onblocked = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

/** Empties IndexedDB; true only when the export is gone from it. */
async function clearUserDatabase(): Promise<boolean> {
  try {
    // Lazy so pages that never touch user data do not pull indexeddb-service and
    // fastbitset into the initial bundle.
    const { clearIndexedDBCache } = await import('@/lib/indexeddb/clear-cache');
    await clearIndexedDBCache();
    return true;
  } catch (error) {
    // Offline, or a hash rotated by a deploy: the chunk is gone, the data is not.
    console.error('[IndexedDB] Failed to clear cache, deleting the database instead:', error);
    return deleteUserDatabase();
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
