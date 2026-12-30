import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/indexeddb/indexeddb-service');

import { useUploadCaveats } from '@/hooks/useUploadCaveats';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';

/**
 * This hook is the returning visitor's half of both caveats: they never
 * re-parse, so the only place either can come from is the stored record. Every
 * branch here defaults to "no caveat", because a warning that fires when
 * nothing is wrong names a correct number as unreliable.
 */
describe('useUploadCaveats', () => {
  const getFileMetadata = vi.mocked(indexedDBService.getFileMetadata);

  const record = (overrides: Record<string, unknown> = {}) =>
    ({
      fileHash: 'hash',
      fileName: 'export.zip',
      fileSize: 1024,
      uploadDate: new Date(),
      accountCount: 10,
      lastAccessed: Date.now(),
      version: 2,
      ...overrides,
    }) as never;

  /**
   * What the hook reports when there is nothing to warn about — its own
   * NO_CAVEATS.
   *
   * `not-applicable` rather than a verdict, because every case that lands here
   * is a record that never told us one: absent field, missing record, or
   * IndexedDB unavailable. Reading those as `no-skew` would report a clean
   * comparison that no parse performed.
   */
  const QUIET = {
    followRequestsUnreadable: false,
    unreadableOptionalBadges: [],
    truncatedRelationshipFile: 'not-applicable',
    dateZones: null,
    datesStale: false,
    // Every assertion against QUIET is taken after the read settled.
    isRead: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reports the caveat stored with the upload', async () => {
    getFileMetadata.mockResolvedValue(record({ followRequestsUnreadable: true }));

    const { result } = renderHook(() => useUploadCaveats('hash'));

    await waitFor(() => expect(result.current.followRequestsUnreadable).toBe(true));
  });

  it('reports unreadable optional badges stored with the upload (GH#117)', async () => {
    getFileMetadata.mockResolvedValue(
      record({ unreadableOptionalBadges: ['close', 'unfollowed'] })
    );

    const { result } = renderHook(() => useUploadCaveats('hash'));

    await waitFor(() =>
      expect(result.current.unreadableOptionalBadges).toEqual(['close', 'unfollowed'])
    );
  });

  it('drops unknown or duplicate entries in stored unreadableOptionalBadges', async () => {
    getFileMetadata.mockResolvedValue(
      record({
        unreadableOptionalBadges: ['close', 'not-a-real-badge', 'close', 'unfollowed'],
      })
    );

    const { result } = renderHook(() => useUploadCaveats('hash'));

    await waitFor(() =>
      expect(result.current.unreadableOptionalBadges).toEqual(['close', 'unfollowed'])
    );
  });

  it('stays quiet when stored unreadableOptionalBadges contains only unknown entries', async () => {
    getFileMetadata.mockResolvedValue(
      record({ dateZones: null, unreadableOptionalBadges: ['bogus'] })
    );

    const { result } = renderHook(() => useUploadCaveats('hash'));

    await waitFor(() => expect(result.current.isRead).toBe(true));
    expect(result.current.unreadableOptionalBadges).toEqual([]);
  });

  it('stays quiet for a record written before the field existed', async () => {
    // Absent means "no caveat" — the same default accountsComplete takes.
    getFileMetadata.mockResolvedValue(record());

    const { result } = renderHook(() => useUploadCaveats('hash'));

    await waitFor(() => expect(getFileMetadata).toHaveBeenCalled());
    // No caveat, but a record without zones is a stale file for dates.
    await waitFor(() => expect(result.current).toEqual({ ...QUIET, datesStale: true }));
  });

  it('stays quiet when the record is gone', async () => {
    getFileMetadata.mockResolvedValue(null);

    const { result } = renderHook(() => useUploadCaveats('hash'));

    await waitFor(() => expect(getFileMetadata).toHaveBeenCalled());
    expect(result.current).toEqual(QUIET);
  });

  it('stays quiet when IndexedDB is unavailable rather than surfacing the failure', async () => {
    getFileMetadata.mockRejectedValue(new Error('IndexedDB unavailable'));

    const { result } = renderHook(() => useUploadCaveats('hash'));

    await waitFor(() => expect(getFileMetadata).toHaveBeenCalled());
    expect(result.current).toEqual(QUIET);
  });

  it('reports which file was truncated', async () => {
    getFileMetadata.mockResolvedValue(record({ truncatedRelationshipFile: 'followers' }));

    const { result } = renderHook(() => useUploadCaveats('hash'));

    await waitFor(() => expect(result.current.truncatedRelationshipFile).toBe('followers'));
    expect(result.current.followRequestsUnreadable).toBe(false);
  });

  it('reports all caveats at once, because they are not alternatives', async () => {
    getFileMetadata.mockResolvedValue(
      record({
        followRequestsUnreadable: true,
        unreadableOptionalBadges: ['restricted', 'unfollowed'],
        truncatedRelationshipFile: 'following',
      })
    );

    const { result } = renderHook(() => useUploadCaveats('hash'));

    await waitFor(() =>
      expect(result.current).toEqual({
        ...QUIET,
        datesStale: true,
        followRequestsUnreadable: true,
        unreadableOptionalBadges: ['restricted', 'unfollowed'],
        truncatedRelationshipFile: 'following',
      })
    );
  });

  it('returns the stored zones and no stale flag', async () => {
    getFileMetadata.mockResolvedValue(record({ dateZones: { following: 'local' } }));

    const { result } = renderHook(() => useUploadCaveats('hash'));

    await waitFor(() => expect(result.current.dateZones).toEqual({ following: 'local' }));
    expect(result.current.datesStale).toBe(false);
  });

  it('marks a record without dateZones stale, and gives it no zones', async () => {
    getFileMetadata.mockResolvedValue(record({ datesStored: true }));

    const { result } = renderHook(() => useUploadCaveats('hash'));

    await waitFor(() => expect(result.current.datesStale).toBe(true));
    expect(result.current.dateZones).toBeNull();
  });

  // The read must have settled before the assertion: a quiet state is also the
  // initial state, so asserting before the promise resolves observes nothing.
  const settled = async () => {
    const hook = renderHook(() => useUploadCaveats('hash'));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    return hook.result.current;
  };

  it('is not stale on a missing record', async () => {
    getFileMetadata.mockResolvedValue(null);

    const caveats = await settled();

    expect(getFileMetadata).toHaveBeenCalledTimes(1);
    expect(caveats.datesStale).toBe(false);
    expect(caveats.dateZones).toBeNull();
  });

  it('is not stale on a failed read', async () => {
    getFileMetadata.mockRejectedValue(new Error('x'));

    const caveats = await settled();

    expect(getFileMetadata).toHaveBeenCalledTimes(1);
    expect(caveats.datesStale).toBe(false);
    expect(caveats.dateZones).toBeNull();
  });

  it('does not touch storage without a file hash', () => {
    const { result } = renderHook(() => useUploadCaveats(null));

    expect(getFileMetadata).not.toHaveBeenCalled();
    expect(result.current).toEqual(QUIET);
  });

  it('should report isRead false while pending and true after success or failure', async () => {
    let resolve!: (v: never) => void;
    getFileMetadata.mockReturnValueOnce(new Promise(r => (resolve = r)));
    const { result, rerender } = renderHook(hash => useUploadCaveats(hash), {
      initialProps: 'hash',
    });
    expect(result.current.isRead).toBe(false);

    await act(async () => resolve(record()));
    expect(result.current.isRead).toBe(true);

    getFileMetadata.mockRejectedValueOnce(new Error('idb'));
    rerender('other');
    expect(result.current.isRead).toBe(false);
    await waitFor(() => expect(result.current.isRead).toBe(true));
  });

  it('should keep a stable identity across renders in the quiet case', async () => {
    getFileMetadata.mockResolvedValue(null);
    const { result, rerender } = renderHook(() => useUploadCaveats('hash'));
    await waitFor(() => expect(result.current.isRead).toBe(true));

    const first = result.current;
    rerender();

    expect(result.current).toBe(first);
  });
});
