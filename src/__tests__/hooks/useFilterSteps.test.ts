import type { BadgeKey } from '@/core/types';
import { useFilterSteps, type UseFilterStepsOptions } from '@/hooks/useFilterSteps';
import { recordArrival, resetFilterSession } from '@/lib/stats/filter-session';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/stats/filter-session', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/stats/filter-session')>();
  return { ...actual, recordArrival: vi.fn(actual.recordArrival) };
});

const defaultList = new Set<BadgeKey>(['notFollowingBack']);

const options: UseFilterStepsOptions = {
  filters: defaultList,
  isDefaultSelection: true,
  selectionReady: false,
  query: '',
  hasLoadedData: true,
  isFiltering: false,
  resultKey: null,
  resultFailed: false,
  displayCount: 1180,
  totalCount: 1180,
  filterCounts: {},
  candidateCounts: null,
  candidateCountsFor: null,
  search: '',
};

const open = (initialProps: UseFilterStepsOptions) =>
  renderHook((props: UseFilterStepsOptions) => useFilterSteps(props), { initialProps });

describe('useFilterSteps arrival', () => {
  beforeEach(() => {
    resetFilterSession();
    vi.mocked(recordArrival).mockClear();
  });

  it('waits until it is known which list is open, then records the default once', () => {
    const { rerender } = open(options);
    expect(recordArrival).not.toHaveBeenCalled();

    rerender({ ...options, selectionReady: true });
    rerender({ ...options, selectionReady: true, displayCount: 150 });

    expect(recordArrival).toHaveBeenCalledTimes(1);
    expect(recordArrival).toHaveBeenCalledWith(['notFollowingBack'], null, 'default');
  });

  it('records the fallback to everyone as our choice too', () => {
    open({ ...options, selectionReady: true, filters: new Set<BadgeKey>() });

    expect(recordArrival).toHaveBeenCalledWith([], null, 'default');
  });

  it('gives the applied url filter precedence over the default', () => {
    open({ ...options, selectionReady: true, appliedUrlFilter: 'pending' });

    expect(recordArrival).toHaveBeenCalledWith(['pending'], null, 'url');
  });

  it('keeps a stored filter as persisted', () => {
    open({
      ...options,
      selectionReady: true,
      isDefaultSelection: false,
      filters: new Set<BadgeKey>(['unfollowed']),
    });

    expect(recordArrival).toHaveBeenCalledWith(['unfollowed'], null, 'persisted');
  });
});
