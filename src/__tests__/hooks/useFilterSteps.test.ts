import type { BadgeKey } from '@/core/types';
import { useFilterSteps, type UseFilterStepsOptions } from '@/hooks/useFilterSteps';
import {
  recordArrival,
  recordReadyMade,
  resetFilterSession,
  resultKeyOf,
} from '@/lib/stats/filter-session';
import { filterTelemetry } from '@/lib/stats/filter-step-events';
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
  readyMade: null,
  readyMadeCounts: null,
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

describe('useFilterSteps with a ready-made list', () => {
  const opened: UseFilterStepsOptions = {
    ...options,
    selectionReady: true,
    readyMade: 'notBackOver3y',
    readyMadeCounts: { notBackOver3y: 64 },
    filterCounts: { notFollowingBack: 150 },
    resultKey: resultKeyOf(defaultList, '', 'notBackOver3y'),
    displayCount: 64,
  };
  const closed = { ...opened, readyMade: null, resultKey: null };

  beforeEach(() => {
    vi.restoreAllMocks();
    resetFilterSession();
    vi.spyOn(filterTelemetry, 'step').mockImplementation(() => {});
    vi.spyOn(filterTelemetry, 'anomaly').mockImplementation(() => {});
  });

  const press = (next: UseFilterStepsOptions) => {
    const { rerender } = open(closed);
    recordReadyMade('notBackOver3y', 'enable', 'notFollowingBack', 'ready_made');
    rerender(next);
    return vi
      .mocked(filterTelemetry.step)
      .mock.calls.map(([step]) => step)
      .filter(step => step.readyMade && step.result);
  };

  it('resolves the step with the rows of that list, and finds nothing wrong with them', () => {
    expect(press(opened)).toMatchObject([{ result: { count: 64 } }]);
    expect(filterTelemetry.anomaly).not.toHaveBeenCalled();
  });

  it('does not take the rows of the parent for it', () => {
    expect(press({ ...opened, resultKey: resultKeyOf(defaultList, '') })).toEqual([]);
  });

  it('reports a list that disagrees with the number on its own button', () => {
    press({ ...opened, readyMadeCounts: { notBackOver3y: 60 } });
    expect(filterTelemetry.anomaly).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'card_vs_list', expected: 60, actual: 64 }),
      1180
    );
  });

  it('expects nothing when that number is not known', () => {
    press({ ...opened, readyMadeCounts: null });
    expect(filterTelemetry.anomaly).not.toHaveBeenCalled();
  });
});
