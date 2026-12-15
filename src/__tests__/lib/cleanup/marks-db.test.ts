import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  MARKS_DATABASE,
  MARKS_STORE,
  MarksDatabase,
  formatLocalDayKey,
  marksDB,
  normalizeHandle,
} from '@/lib/cleanup/marks-db';
import { clearIndexedDBCache } from '@/lib/indexeddb/clear-cache';
import { dbCache } from '@/lib/indexeddb/indexeddb-cache';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';

function deleteMarksDatabase(): Promise<'deleted' | 'blocked'> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(MARKS_DATABASE);
    req.onsuccess = () => resolve('deleted');
    req.onblocked = () => resolve('blocked');
    req.onerror = () => reject(req.error);
  });
}

describe('marks-db', () => {
  beforeEach(async () => {
    marksDB.close();
    await deleteMarksDatabase();
  });

  afterEach(() => {
    marksDB.close();
  });

  describe('constants, normalizeHandle, and formatLocalDayKey', () => {
    it('exports the expected database and store names', () => {
      expect(MARKS_DATABASE).toBe('safeunfollow-marks-v1');
      expect(MARKS_STORE).toBe('marks');
    });

    it('normalizes handles by trimming, stripping leading @, and lowercasing', () => {
      expect(normalizeHandle('@Build.Jason23 ')).toBe('build.jason23');
      expect(normalizeHandle('  @ALICE_Wonder_99  ')).toBe('alice_wonder_99');
      expect(normalizeHandle('plain.user')).toBe('plain.user');
      expect(normalizeHandle('   ')).toBe('');
    });

    it('formats local calendar day keys in local time (YYYY-MM-DD)', () => {
      const lateNight = new Date(2026, 0, 5, 23, 59, 0).getTime();
      const justAfterMidnight = new Date(2026, 0, 6, 0, 1, 0).getTime();

      expect(formatLocalDayKey(lateNight)).toBe('2026-01-05');
      expect(formatLocalDayKey(justAfterMidnight)).toBe('2026-01-06');
    });
  });

  describe('CRUD operations', () => {
    it('supports putMark, getAllMarks, overwrite, deleteMark, and clearAllMarks', async () => {
      const db = new MarksDatabase();
      const t1 = new Date(2026, 3, 10, 14, 0, 0).getTime();
      const t2 = new Date(2026, 3, 11, 9, 30, 0).getTime();

      expect((await db.getAllMarks()).size).toBe(0);

      const saved = await db.putMark('@Build.Jason23 ', 'unfollowed', t1);
      expect(saved).toEqual({
        username: 'build.jason23',
        state: 'unfollowed',
        updatedAt: t1,
        dayKey: '2026-04-10',
      });

      await db.putMark('Second_User', 'kept', t1);
      await db.putMark('@ghost.account', 'gone', t1);

      const all = await db.getAllMarks();
      expect(all.size).toBe(3);
      expect(all.get('build.jason23')).toEqual(saved);
      expect(all.get('second_user')?.state).toBe('kept');
      expect(all.get('ghost.account')?.state).toBe('gone');

      // Upsert existing handle
      const updated = await db.putMark('BUILD.JASON23', 'kept', t2);
      expect(updated.state).toBe('kept');
      expect(updated.dayKey).toBe('2026-04-11');
      expect((await db.getAllMarks()).get('build.jason23')?.state).toBe('kept');

      // Delete handle with unnormalized input
      await db.deleteMark('@Build.Jason23 ');
      const afterDelete = await db.getAllMarks();
      expect(afterDelete.has('build.jason23')).toBe(false);
      expect(afterDelete.size).toBe(2);

      // Clear all
      await db.clearAllMarks();
      expect((await db.getAllMarks()).size).toBe(0);

      db.close();
    });
  });

  describe('isolation from instagram-tracker-v2 and Clear Data integration', () => {
    it('survives instagram-tracker-v2 writes and dbCache.clear(), and clears on clearIndexedDBCache()', async () => {
      const now = new Date(2026, 4, 20, 12, 0, 0).getTime();
      await marksDB.putMark('kept_friend', 'kept', now);
      await marksDB.putMark('old_brand', 'unfollowed', now);

      const fileHash = 'marks-survival-hash';
      await indexedDBService.saveFileMetadata({
        fileHash,
        fileName: 'export.zip',
        fileSize: 512,
        uploadDate: new Date('2026-05-20'),
        accountCount: 2,
        lastAccessed: now,
        version: 2,
      });
      await indexedDBService.storeAllAccounts(
        fileHash,
        [
          { username: 'kept_friend', badges: { following: 1_700_000_000 } },
          { username: 'old_brand', badges: { following: 1_700_000_100 } },
        ],
        { following: 'utc' }
      );

      // Re-uploading or clearing only the parsed export cache must not touch marksDB
      await dbCache.clear();
      expect(await indexedDBService.getFileMetadata(fileHash)).toBeNull();

      const surviving = await marksDB.getAllMarks();
      expect(surviving.size).toBe(2);
      expect(surviving.get('kept_friend')?.state).toBe('kept');

      // Explicit Clear Data clears both export cache and marksDB
      await clearIndexedDBCache();
      expect((await marksDB.getAllMarks()).size).toBe(0);
    });
  });

  describe('onversionchange behavior', () => {
    it('closes its open connection on versionchange so deleteDatabase succeeds immediately and reopens cleanly', async () => {
      const db = new MarksDatabase();
      await db.putMark('alice', 'kept', new Date(2026, 5, 1, 10, 0, 0).getTime());

      await expect(deleteMarksDatabase()).resolves.toBe('deleted');

      // Subsequent operations reopen a fresh database without throwing
      expect((await db.getAllMarks()).size).toBe(0);
      await db.putMark('bob', 'unfollowed', new Date(2026, 5, 1, 11, 0, 0).getTime());
      expect((await db.getAllMarks()).has('bob')).toBe(true);

      db.close();
    });

    it('ignores blank or punctuation-only handles without storing an empty key', async () => {
      const db = new MarksDatabase();
      await db.putMark('   ', 'unfollowed');
      await db.putMark('@@@', 'kept');
      expect((await db.getAllMarks()).size).toBe(0);
      await expect(db.deleteMark('   ')).resolves.toBeUndefined();
      db.close();
    });
  });

  describe('missing indexedDB fallback', () => {
    it('degrades gracefully without throwing when indexedDB is temporarily undefined', async () => {
      const originalIndexedDB = globalThis.indexedDB;
      const db = new MarksDatabase();
      const now = new Date(2026, 5, 2, 12, 0, 0).getTime();

      Object.defineProperty(globalThis, 'indexedDB', {
        value: undefined,
        configurable: true,
        writable: true,
      });

      try {
        const empty = await db.getAllMarks();
        expect(empty.size).toBe(0);

        const record = await db.putMark('@NoIDB_User', 'unfollowed', now);
        expect(record).toEqual({
          username: 'noidb_user',
          state: 'unfollowed',
          updatedAt: now,
          dayKey: '2026-06-02',
        });

        await expect(db.deleteMark('noidb_user')).resolves.toBeUndefined();
        await expect(db.clearAllMarks()).resolves.toBeUndefined();
      } finally {
        Object.defineProperty(globalThis, 'indexedDB', {
          value: originalIndexedDB,
          configurable: true,
          writable: true,
        });
      }
    });
  });
});
