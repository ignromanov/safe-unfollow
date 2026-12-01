import { useEffect } from 'react';

import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { useAppStore } from '@/lib/store';

/**
 * Forgets the persisted file when its accounts are no longer in IndexedDB.
 *
 * The store (localStorage) says which file was analysed; the accounts live in IndexedDB,
 * and the two can part. A Clear Data delete that was blocked stays queued and completes
 * once the blocking connection closes — typically on the reload its error message asks
 * for — and browsers can evict the database on their own. A list drawn from the
 * persisted claim would then read a deleted database as "nobody unfollowed you".
 *
 * Only a definite absence clears the store. A read that fails (a blocked open, an
 * unavailable IndexedDB) proves nothing about the data and leaves it alone.
 */
export function useForgetDeletedFile(fileHash: string | null): void {
  useEffect(() => {
    if (!fileHash) return;
    let isCurrent = true;
    indexedDBService
      .getFileMetadata(fileHash)
      .then(record => {
        if (isCurrent && record === null) useAppStore.getState().clearData();
      })
      .catch(() => {});
    return () => {
      isCurrent = false;
    };
  }, [fileHash]);
}
