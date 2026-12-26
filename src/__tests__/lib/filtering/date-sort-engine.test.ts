import 'fake-indexeddb/auto';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AccountBadges, BadgeMap } from '@/core/types';
import { IndexedDBFilterEngine } from '@/lib/filtering/IndexedDBFilterEngine';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { filterWorkerApi, resetWorkerState } from '@/workers/filter-worker';

const DAY = 86_400;
const NOON = 19_700 * DAY + DAY / 2;

const store = async (hash: string, rows: BadgeMap[]): Promise<void> => {
  const accounts: AccountBadges[] = rows.map((badges, i) => ({ username: `user${i}`, badges }));
  await indexedDBService.saveFileMetadata({
    fileHash: hash,
    fileName: 'export.zip',
    fileSize: 1,
    uploadDate: new Date(),
    accountCount: accounts.length,
    lastAccessed: Date.now(),
    version: 2,
  });
  await indexedDBService.storeAllAccounts(hash, accounts, {
    following: 'utc',
    followers: 'utc',
    pending: 'utc',
  });
};

const ROWS: BadgeMap[] = [
  { following: NOON },
  { following: true },
  { following: NOON - 3 * DAY, followers: NOON - DAY },
  { pending: NOON - 2 * DAY },
];

describe('sorting by date over a stored export', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    resetWorkerState();
    await store('dated', ROWS);
    await store('undated', [{ following: true }, { followers: true }]);
  });

  it('orders the whole file by the dates of its rows, undated last', async () => {
    const engine = new IndexedDBFilterEngine();
    await engine.init('dated', ROWS.length);
    const newest = await engine.sortByDate(null, 'newest');
    expect(Array.from(newest.indices)).toEqual([0, 2, 3, 1]);
    expect(newest.dated).toBe(3);
    expect(Array.from((await engine.sortByDate([0, 1, 3], 'oldest')).indices)).toEqual([3, 0, 1]);
  });

  it('knows a list with a dated row from one without', async () => {
    const engine = new IndexedDBFilterEngine();
    await engine.init('dated', ROWS.length);
    expect(await engine.hasDates(null)).toBe(true);
    expect(await engine.hasDates([1, 3])).toBe(true);
    expect(await engine.hasDates([1])).toBe(false);
  });

  it('forgets the dates of one file when it is started on another', async () => {
    const engine = new IndexedDBFilterEngine();
    await engine.init('dated', ROWS.length);
    await engine.sortByDate(null, 'newest');
    await engine.init('undated', 2);
    expect(await engine.hasDates(null)).toBe(false);
    expect((await engine.sortByDate(null, 'newest')).dated).toBe(0);
  });

  it('reads the dates again after a read that failed', async () => {
    const engine = new IndexedDBFilterEngine();
    await engine.init('dated', ROWS.length);
    vi.spyOn(indexedDBService, 'getDateColumn').mockRejectedValueOnce(new Error('closed'));
    await expect(engine.hasDates(null)).rejects.toThrow('closed');
    expect(await engine.hasDates(null)).toBe(true);
  });

  it('answers through the worker, and refuses before it is started', async () => {
    await expect(filterWorkerApi.hasDates(null)).rejects.toThrow('Engine not initialized');
    await expect(filterWorkerApi.sortByDate(null, 'oldest')).rejects.toThrow(
      'Engine not initialized'
    );
    await filterWorkerApi.initialize('dated', ROWS.length);
    expect(await filterWorkerApi.hasDates(Uint32Array.of(1))).toBe(false);
    const sorted = await filterWorkerApi.sortByDate(null, 'oldest');
    expect(Array.from(sorted.indices)).toEqual([3, 2, 0, 1]);
  });
});
