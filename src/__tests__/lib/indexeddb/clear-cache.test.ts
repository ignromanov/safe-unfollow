import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';

import {
  CLEANUP_LOCAL_STORAGE_KEYS,
  CLEANUP_SESSION_STORAGE_KEYS,
} from '@/lib/cleanup/storage-keys';
import { clearIndexedDBCache } from '@/lib/indexeddb/clear-cache';

const ALL_KEYS = [...CLEANUP_LOCAL_STORAGE_KEYS, ...CLEANUP_SESSION_STORAGE_KEYS];

describe('clearIndexedDBCache', () => {
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('removes every su-cleanup-* flag', async () => {
    for (const key of CLEANUP_LOCAL_STORAGE_KEYS) localStorage.setItem(key, '1');
    for (const key of CLEANUP_SESSION_STORAGE_KEYS) sessionStorage.setItem(key, '1');
    localStorage.setItem('su-unrelated', 'keep');

    await clearIndexedDBCache();

    for (const key of CLEANUP_LOCAL_STORAGE_KEYS) expect(localStorage.getItem(key)).toBeNull();
    for (const key of CLEANUP_SESSION_STORAGE_KEYS) expect(sessionStorage.getItem(key)).toBeNull();
    expect(localStorage.getItem('su-unrelated')).toBe('keep');
  });

  it('lists exactly the su-cleanup-* keys the queue hook writes', () => {
    const source = readFileSync('src/hooks/useCleanupQueue.ts', 'utf8');
    const written = [...source.matchAll(/'(su-cleanup-[a-z-]+)'/g)].map(m => m[1]);
    expect([...new Set(written)].sort()).toEqual([...ALL_KEYS].sort());
  });
});
