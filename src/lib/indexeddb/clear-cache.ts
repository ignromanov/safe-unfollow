import { dbCache } from './indexeddb-cache';

/**
 * Dynamically imported by `useDataManagement` when clearing user data so
 * `indexeddb-cache` (and `fastbitset`) stay out of the entry bundle without
 * marking `indexeddb-cache` itself as an on-demand dynamic entry.
 */
export async function clearIndexedDBCache(): Promise<void> {
  await dbCache.clear();
}
