import { DB_CONFIG } from '@/lib/indexeddb/indexeddb-schema';
import { IndexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { describe, expect, it } from 'vitest';

import 'fake-indexeddb/auto';

/**
 * Clear Data's fallback deletes the database with \`indexedDB.deleteDatabase\` when the
 * clear-cache chunk cannot load. On /results — where the button lives — this tab already
 * holds a connection through the service (and the parse worker holds another), so a
 * service that ignores \`versionchange\` blocks its own tab's delete: the reader gets the
 * honest error instead of the deletion they asked for, and the blocked request stays
 * queued, completing after the reload behind a store that still claims the file.
 *
 * Own file for the same reason as indexeddb-service-onblocked.test.ts: a fresh
 * fake-indexeddb instance, so connection ordering starts from a clean database.
 */
function deleteOutcome(): Promise<'deleted' | 'blocked'> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_CONFIG.name);
    request.onsuccess = () => resolve('deleted');
    request.onblocked = () => resolve('blocked');
    request.onerror = () => reject(request.error);
  });
}

describe('IndexedDBService — yields to a delete (versionchange)', () => {
  it('closes its connection so a delete from this tab is not blocked by it', async () => {
    const service = new IndexedDBService();
    await expect(service.getFileMetadata('anything')).resolves.toBeNull();

    await expect(deleteOutcome()).resolves.toBe('deleted');
  });

  it('reopens on the next call instead of reusing the closed connection', async () => {
    const service = new IndexedDBService();
    await service.getFileMetadata('anything');
    await deleteOutcome();

    await expect(service.getFileMetadata('anything')).resolves.toBeNull();
  });
});
