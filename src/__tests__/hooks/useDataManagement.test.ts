import 'fake-indexeddb/auto';
import { renderHook, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MARKS_DATABASE as SCHEMA_MARKS_DATABASE } from '@/lib/cleanup/marks-db';
import { DB_CONFIG } from '@/lib/indexeddb/indexeddb-schema';

/**
 * velum-cdpo, 2026-12-01 (decision …-a-delete-that-can-fail-must-say-so-…): the dialog
 * promises a deletion that "cannot be undone", and a shared-device reader relies on it. Since
 * #364 the IndexedDB clear lives in a lazy chunk; when that chunk failed (offline, a rotated
 * hash) the store was cleared, the export stayed in IndexedDB, and nothing said so.
 */

const mockClearData = vi.fn();
const mockSetUploadInfo = vi.fn();

vi.mock('@/lib/store', () => ({
  useAppStore: vi.fn(selector =>
    selector({ clearData: mockClearData, setUploadInfo: mockSetUploadInfo })
  ),
}));

const DB = DB_CONFIG.name;
const MARKS_DB = 'safeunfollow-marks-v1';

/** A database holding one record, as an uploaded export leaves it. */
function seed(dbName: string = DB, storeName: string = 'files'): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put({ name: 'export' }, 'hash1');
      tx.oncomplete = () => resolve(db);
      tx.onerror = () => reject(tx.error);
    };
    request.onerror = () => reject(request.error);
  });
}

async function databaseExists(dbName: string = DB): Promise<boolean> {
  return (await indexedDB.databases()).some(d => d.name === dbName);
}

async function loadHook(clearCache: 'resolves' | 'chunk-fails') {
  vi.resetModules();
  vi.doMock('@/lib/indexeddb/clear-cache', () => {
    if (clearCache === 'chunk-fails') throw new TypeError('Importing a module script failed.');
    return { clearIndexedDBCache: vi.fn(async () => {}) };
  });
  const mod = await import('@/hooks/useDataManagement');
  return renderHook(() => mod.useDataManagement()).result;
}

describe('useDataManagement', () => {
  let held: IDBDatabase | null = null;
  let heldMarks: IDBDatabase | null = null;

  beforeEach(async () => {
    vi.clearAllMocks();
    await Promise.all(
      [DB, MARKS_DB].map(
        name =>
          new Promise<void>(resolve => {
            const r = indexedDB.deleteDatabase(name);
            r.onsuccess = r.onerror = () => resolve();
          })
      )
    );
  });

  afterEach(() => {
    held?.close();
    held = null;
    heldMarks?.close();
    heldMarks = null;
    vi.doUnmock('@/lib/indexeddb/clear-cache');
  });

  it('names the databases the schemas open', async () => {
    const { USER_DATABASE, MARKS_DATABASE } = await import('@/hooks/useDataManagement');
    expect(USER_DATABASE).toBe(DB_CONFIG.name);
    expect(MARKS_DATABASE).toBe('safeunfollow-marks-v1');
    expect(MARKS_DATABASE).toBe(SCHEMA_MARKS_DATABASE);
  });

  it('clears IndexedDB first, then the store, and reports success', async () => {
    const result = await loadHook('resolves');
    const { clearIndexedDBCache } = await import('@/lib/indexeddb/clear-cache');

    let ok: boolean | undefined;
    await act(async () => {
      ok = await result.current.handleClearData();
    });

    expect(ok).toBe(true);
    expect(mockClearData).toHaveBeenCalledTimes(1);
    expect(mockSetUploadInfo).toHaveBeenCalledWith({
      currentFileName: null,
      uploadStatus: 'idle',
      uploadError: null,
      fileSize: undefined,
      uploadDate: undefined,
    });
    expect(vi.mocked(clearIndexedDBCache).mock.invocationCallOrder[0]).toBeLessThan(
      mockClearData.mock.invocationCallOrder[0]!
    );
  });

  it('deletes both user and marks databases when the clear chunk does not load', async () => {
    (await seed(DB, 'files')).close();
    (await seed(MARKS_DB, 'marks')).close();
    const result = await loadHook('chunk-fails');

    let ok: boolean | undefined;
    await act(async () => {
      ok = await result.current.handleClearData();
    });

    expect(ok).toBe(true);
    expect(await databaseExists(DB)).toBe(false);
    expect(await databaseExists(MARKS_DB)).toBe(false);
    expect(mockClearData).toHaveBeenCalledTimes(1);
  });

  it('also removes every su-cleanup-* flag when the clear chunk does not load', async () => {
    const { CLEANUP_LOCAL_STORAGE_KEYS, CLEANUP_SESSION_STORAGE_KEYS } =
      await import('@/lib/cleanup/storage-keys');
    for (const key of CLEANUP_LOCAL_STORAGE_KEYS) localStorage.setItem(key, '1');
    for (const key of CLEANUP_SESSION_STORAGE_KEYS) sessionStorage.setItem(key, '1');
    const result = await loadHook('chunk-fails');

    await act(async () => {
      await result.current.handleClearData();
    });

    for (const key of CLEANUP_LOCAL_STORAGE_KEYS) expect(localStorage.getItem(key)).toBeNull();
    for (const key of CLEANUP_SESSION_STORAGE_KEYS) expect(sessionStorage.getItem(key)).toBeNull();
  });

  // The failure Velum names: nothing may look cleared while IndexedDB still holds the export.
  it('reports failure and clears nothing when USER_DATABASE cannot be deleted', async () => {
    held = await seed(DB, 'files'); // an open connection that never yields blocks deleteDatabase
    (await seed(MARKS_DB, 'marks')).close();
    const result = await loadHook('chunk-fails');

    let ok: boolean | undefined;
    await act(async () => {
      ok = await result.current.handleClearData();
    });

    expect(ok).toBe(false);
    expect(mockClearData).not.toHaveBeenCalled();
    expect(mockSetUploadInfo).not.toHaveBeenCalled();
    const still = await new Promise(resolve => {
      const get = held!.transaction('files').objectStore('files').get('hash1');
      get.onsuccess = () => resolve(get.result);
    });
    expect(still).toEqual({ name: 'export' });
  });

  it('reports failure and clears nothing when MARKS_DATABASE is blocked during fallback delete', async () => {
    (await seed(DB, 'files')).close();
    heldMarks = await seed(MARKS_DB, 'marks');
    const result = await loadHook('chunk-fails');

    let ok: boolean | undefined;
    await act(async () => {
      ok = await result.current.handleClearData();
    });

    expect(ok).toBe(false);
    expect(mockClearData).not.toHaveBeenCalled();
    expect(mockSetUploadInfo).not.toHaveBeenCalled();
  });

  // The same export uploaded again is a new visit to it, so it opens on the default list.
  it('forgets which files the reader had already filtered', async () => {
    const result = await loadHook('resolves');
    // Imported after loadHook: it resets the module registry, and the hook holds the new instance.
    const { markReaderActed, hasReaderActed } = await import('@/lib/results/reader-acted');
    markReaderActed('hash1');

    await act(async () => {
      await result.current.handleClearData();
    });

    expect(hasReaderActed('hash1')).toBe(false);
  });

  it('removes the legacy analytics_last_upload key while preserving umami-opt-out', async () => {
    localStorage.setItem('analytics_last_upload', JSON.stringify({ hash: 'old', timestamp: 1 }));
    localStorage.setItem('umami-opt-out', 'true');
    const result = await loadHook('resolves');

    await act(async () => {
      await result.current.handleClearData();
    });

    expect(localStorage.getItem('analytics_last_upload')).toBeNull();
    expect(localStorage.getItem('umami-opt-out')).toBe('true');
    localStorage.removeItem('umami-opt-out');
  });

  it('keeps a stable handleClearData reference', async () => {
    vi.resetModules();
    const mod = await import('@/hooks/useDataManagement');
    const { result, rerender } = renderHook(() => mod.useDataManagement());
    const first = result.current.handleClearData;
    rerender();
    expect(result.current.handleClearData).toBe(first);
  });
});
