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

  it('keeps every su-cleanup-* literal in storage-keys, so no writer can use an unlisted key', () => {
    for (const writer of ['src/hooks/useCleanupQueue.ts', 'src/lib/cleanup/open-list.ts']) {
      expect(readFileSync(writer, 'utf8').match(/'su-cleanup-[a-z-]+'/g)).toBeNull();
    }
    expect(new Set(ALL_KEYS).size).toBe(7);
    expect(ALL_KEYS.every(key => key.startsWith('su-cleanup-'))).toBe(true);
  });
});
