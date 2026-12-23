import type { BadgeKey } from '@/core/types';
import { useBadgeCounts } from '@/hooks/useBadgeCounts';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/indexeddb/indexeddb-service');

const stats = { following: 5, followers: 5, notFollowingBack: 2 } as Record<BadgeKey, number>;
const failTwice = () =>
  vi
    .mocked(indexedDBService.getBadgeStats)
    .mockRejectedValueOnce(new Error('idb'))
    .mockRejectedValueOnce(new Error('idb'));

describe('useBadgeCounts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(indexedDBService.getBadgeStats).mockResolvedValue(stats);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const open = () =>
    renderHook(({ hash }) => useBadgeCounts(hash), {
      initialProps: { hash: 'test-hash-123' as string | null },
    });

  it('reports loading with an empty map until the read resolves', async () => {
    let resolveStats!: (v: Record<BadgeKey, number>) => void;
    vi.mocked(indexedDBService.getBadgeStats).mockReturnValue(new Promise(r => (resolveStats = r)));

    const { result } = open();
    expect(result.current.countsStatus).toBe('loading');
    expect(result.current.filterCounts).toEqual({});

    await act(async () => resolveStats(stats));
    expect(result.current.countsStatus).toBe('ready');
    expect(result.current.filterCounts).toEqual(stats);
    expect(indexedDBService.getBadgeStats).toHaveBeenCalledWith('test-hash-123');
  });

  it('retries the read once before reporting an error', async () => {
    failTwice();

    const { result } = open();

    await waitFor(() => expect(result.current.countsStatus).toBe('error'));
    expect(indexedDBService.getBadgeStats).toHaveBeenCalledTimes(2);
    expect(console.error).toHaveBeenCalled();
  });

  it('recovers on the silent retry when the second read succeeds', async () => {
    vi.mocked(indexedDBService.getBadgeStats).mockRejectedValueOnce(new Error('idb'));

    const { result } = open();

    await waitFor(() => expect(result.current.countsStatus).toBe('ready'));
    expect(indexedDBService.getBadgeStats).toHaveBeenCalledTimes(2);
    expect(result.current.filterCounts).toEqual(stats);
  });

  it('reads again on retryCounts', async () => {
    failTwice();
    const { result } = open();
    await waitFor(() => expect(result.current.countsStatus).toBe('error'));

    act(() => result.current.retryCounts());
    expect(result.current.countsStatus).toBe('loading');

    await waitFor(() => expect(result.current.countsStatus).toBe('ready'));
  });

  it('does not start a second read while a retry is in flight', async () => {
    failTwice();
    const { result } = open();
    await waitFor(() => expect(result.current.countsStatus).toBe('error'));

    act(() => {
      result.current.retryCounts();
      result.current.retryCounts();
    });

    await waitFor(() => expect(result.current.countsStatus).toBe('ready'));
    expect(indexedDBService.getBadgeStats).toHaveBeenCalledTimes(3);
  });

  it('is loading again as soon as the file changes, then reads the new counts', async () => {
    const { result, rerender } = open();
    await waitFor(() => expect(result.current.countsStatus).toBe('ready'));

    const next = { ...stats, following: 20 };
    vi.mocked(indexedDBService.getBadgeStats).mockResolvedValue(next);
    rerender({ hash: 'other-hash' });
    expect(result.current.countsStatus).toBe('loading');

    await waitFor(() => expect(result.current.filterCounts).toEqual(next));
    expect(indexedDBService.getBadgeStats).toHaveBeenCalledWith('other-hash');
  });

  it('does not read without a file', () => {
    renderHook(() => useBadgeCounts(null));

    expect(indexedDBService.getBadgeStats).not.toHaveBeenCalled();
  });
});
