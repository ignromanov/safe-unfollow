import { marksDB } from '@/lib/cleanup/marks-db';
import { dbCache } from './indexeddb-cache';

/**
 * Dynamically imported by `useDataManagement` when clearing user data so
 * `indexeddb-cache`, `marks-db`, and `fastbitset` stay out of the entry bundle
 * without marking `indexeddb-cache` itself as an on-demand dynamic entry.
 */
export async function clearIndexedDBCache(): Promise<void> {
  await Promise.all([dbCache.clear(), marksDB.clearAllMarks()]);
  try {
    localStorage.removeItem('su-cleanup-stopped-day');
    localStorage.removeItem('su-cleanup-above-pace-day');
    localStorage.removeItem('su-cleanup-ask-paused');
    sessionStorage.removeItem('su-cleanup-return-resume');
  } catch {
    // localStorage may be unavailable (private browsing / restricted storage)
  }
}
