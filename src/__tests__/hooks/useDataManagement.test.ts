import 'fake-indexeddb/auto';
import { renderHook, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

/** A database holding one record, as an uploaded export leaves it. */
function seed(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').put({ name: 'export' }, 'hash1');
      tx.oncomplete = () => resolve(db);
      tx.onerror = () => reject(tx.error);
    };
    request.onerror = () => reject(request.error);
  });
}

async function databaseExists(): Promise<boolean> {
  return (await indexedDB.databases()).some(d => d.name === DB);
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

  beforeEach(async () => {
    vi.clearAllMocks();
    await new Promise<void>(resolve => {
      const r = indexedDB.deleteDatabase(DB);
      r.onsuccess = r.onerror = () => resolve();
    });
  });

  afterEach(() => {
    held?.close();
    held = null;
    vi.doUnmock('@/lib/indexeddb/clear-cache');
  });

  it('names the database the schema opens', async () => {
    const { USER_DATABASE } = await import('@/hooks/useDataManagement');
    expect(USER_DATABASE).toBe(DB_CONFIG.name);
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

  it('deletes the database itself when the clear chunk does not load', async () => {
    (await seed()).close();
    const result = await loadHook('chunk-fails');

    let ok: boolean | undefined;
    await act(async () => {
      ok = await result.current.handleClearData();
    });

    expect(ok).toBe(true);
    expect(await databaseExists()).toBe(false);
    expect(mockClearData).toHaveBeenCalledTimes(1);
  });

  // The failure Velum names: nothing may look cleared while IndexedDB still holds the export.
  it('reports failure and clears nothing when the database cannot be deleted either', async () => {
    held = await seed(); // an open connection that never yields blocks deleteDatabase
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
