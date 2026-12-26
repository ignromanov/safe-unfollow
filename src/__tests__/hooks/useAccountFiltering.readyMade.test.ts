import type { BadgeKey } from '@/core/types';
import { useAccountFiltering } from '@/hooks/useAccountFiltering';
import { useFilterWorker } from '@/hooks/useFilterWorker';
import { IndexedDBFilterEngine } from '@/lib/filtering/IndexedDBFilterEngine';
import type { ReadyMadeCounts, ReadyMadeId } from '@/lib/results/ready-made';
import { resultKeyOf } from '@/lib/stats/filter-session';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/useFilterWorker');
vi.mock('@/lib/filtering/IndexedDBFilterEngine');

const NOW = 1_798_000_000_000;
const NOT_BACK = new Set<BadgeKey>(['notFollowingBack']);
const NOBODY = new Set<BadgeKey>();
const COUNTS: ReadyMadeCounts = { notBackOver3y: 2 };

interface Props {
  fileHash: string;
  filters: Set<BadgeKey>;
  selected: ReadyMadeId | null;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => (resolve = r));
  return { promise, resolve };
}

describe('useAccountFiltering with a ready-made list', () => {
  const worker = {
    filterToIndices: vi.fn(),
    candidateCounts: vi.fn(),
    readyMadeCounts: vi.fn(),
    readyMadeToIndices: vi.fn(),
    retry: vi.fn(),
  };
  const useWorker = (state: { isReady: boolean; hasError: boolean }) =>
    vi.mocked(useFilterWorker).mockReturnValue({ ...worker, ...state } as never);

  const setup = (initial: Partial<Props> = {}) =>
    renderHook(
      ({ fileHash, filters, selected }: Props) =>
        useAccountFiltering({
          fileHash,
          accountCount: 50,
          filters,
          readyMade: { selected, now: NOW },
        }),
      { initialProps: { fileHash: 'a', filters: NOT_BACK, selected: 'notBackOver3y', ...initial } }
    );

  beforeEach(() => {
    vi.resetAllMocks();
    worker.filterToIndices.mockResolvedValue([1, 2, 3]);
    worker.candidateCounts.mockResolvedValue(null);
    worker.readyMadeCounts.mockResolvedValue(COUNTS);
    worker.readyMadeToIndices.mockResolvedValue([1, 3]);
    useWorker({ isReady: true, hasError: false });
  });
  afterEach(() => vi.restoreAllMocks());

  it('should ask nothing about ready-made lists unless the page does', async () => {
    const { result } = renderHook(() =>
      useAccountFiltering({ fileHash: 'a', accountCount: 50, filters: NOT_BACK })
    );
    await waitFor(() => expect(result.current.listStatus).toBe('ready'));

    expect(worker.readyMadeCounts).not.toHaveBeenCalled();
    expect(worker.readyMadeToIndices).not.toHaveBeenCalled();
    expect(result.current.readyMadeCounts).toBeNull();
  });

  it('should give the sizes while the parent list is open', async () => {
    const { result } = setup({ selected: null });
    await waitFor(() => expect(result.current.readyMadeCounts).toEqual(COUNTS));

    expect(result.current.filteredIndices).toEqual([1, 2, 3]);
    expect(worker.readyMadeToIndices).not.toHaveBeenCalled();
  });

  it('should show the rows of the chosen list, sized and read at one moment', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.listStatus).toBe('ready'));

    expect(result.current.filteredIndices).toEqual([1, 3]);
    expect(result.current.resultKey).toBe(resultKeyOf(NOT_BACK, '', 'notBackOver3y'));
    expect(worker.readyMadeToIndices).toHaveBeenCalledWith('notBackOver3y', '', NOW);
    expect(worker.readyMadeCounts).toHaveBeenCalledWith(NOW);
    expect(worker.filterToIndices).not.toHaveBeenCalled();
  });

  it('should answer from the fallback engine when the worker is gone', async () => {
    const engine = {
      init: vi.fn().mockResolvedValue(undefined),
      clear: vi.fn(),
      candidateCounts: vi.fn().mockResolvedValue(null),
      readyMadeCounts: vi.fn().mockResolvedValue(COUNTS),
      readyMadeToIndices: vi.fn().mockResolvedValue([1, 3]),
    };
    vi.mocked(IndexedDBFilterEngine).mockImplementation(() => engine as never);
    useWorker({ isReady: false, hasError: true });

    const { result } = setup();
    await waitFor(() => expect(result.current.listStatus).toBe('ready'));

    expect(result.current.filteredIndices).toEqual([1, 3]);
    await waitFor(() => expect(result.current.readyMadeCounts).toEqual(COUNTS));
    expect(engine.readyMadeToIndices).toHaveBeenCalledWith('notBackOver3y', '', NOW);
    expect(worker.readyMadeToIndices).not.toHaveBeenCalled();
  });

  it('should not call the old rows ready after the list is taken off', async () => {
    const { result, rerender } = setup();
    await waitFor(() => expect(result.current.listStatus).toBe('ready'));
    const parent = deferred<number[]>();
    worker.filterToIndices.mockReturnValue(parent.promise);

    rerender({ fileHash: 'a', filters: NOT_BACK, selected: null });

    expect(result.current.listStatus).toBe('refreshing');
    expect(result.current.isFiltering).toBe(true);
    expect(result.current.resultKey).toBe(resultKeyOf(NOT_BACK, '', 'notBackOver3y'));
    await act(async () => parent.resolve([1, 2, 3]));
    expect(result.current).toMatchObject({ listStatus: 'ready', filteredIndices: [1, 2, 3] });
  });

  it('should not read a chosen list without filters as everyone', async () => {
    const { result } = setup({ filters: NOBODY });
    expect(result.current.listStatus).toBe('loading');
    await waitFor(() => expect(result.current.listStatus).toBe('ready'));
    expect(result.current.filteredIndices).toEqual([1, 3]);
  });

  it('should report a list that cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    worker.readyMadeToIndices.mockRejectedValue(new Error('boom'));
    const { result } = setup();
    await waitFor(() => expect(result.current.listStatus).toBe('error'));
  });

  it.each([
    ['fails', () => worker.readyMadeCounts.mockRejectedValue(new Error('boom'))],
    ['is unknown', () => worker.readyMadeCounts.mockResolvedValue(null)],
  ])('should keep the rows when the size count %s', async (_, given) => {
    given();
    const { result } = setup();
    await waitFor(() => expect(result.current.listStatus).toBe('ready'));
    expect(result.current.readyMadeCounts).toBeNull();
    expect(result.current.filteredIndices).toEqual([1, 3]);
  });

  it('should never show the sizes of one file under another', async () => {
    const { result, rerender } = setup({ selected: null });
    await waitFor(() => expect(result.current.readyMadeCounts).toEqual(COUNTS));

    const second = deferred<ReadyMadeCounts>();
    worker.readyMadeCounts.mockReturnValue(second.promise);
    rerender({ fileHash: 'b', filters: NOT_BACK, selected: null });
    expect(result.current.readyMadeCounts).toBeNull();

    worker.readyMadeCounts.mockResolvedValue({ closeNotBack: 7 });
    rerender({ fileHash: 'c', filters: NOT_BACK, selected: null });
    await waitFor(() => expect(result.current.readyMadeCounts).toEqual({ closeNotBack: 7 }));
    await act(async () => second.resolve({ closeNotBack: 1 }));
    expect(result.current.readyMadeCounts).toEqual({ closeNotBack: 7 });
  });

  it.each([
    ['its parent', NOT_BACK],
    ['no filter', NOBODY],
  ])(
    'should look in the whole file when a search in the list finds nobody (%s)',
    async (_, filters) => {
      const { result } = setup({ filters });
      await waitFor(() => expect(result.current.listStatus).toBe('ready'));
      worker.readyMadeToIndices.mockResolvedValue([]);
      worker.filterToIndices.mockResolvedValue([8, 9]);

      act(() => result.current.setQuery('ann'));
      await waitFor(() => expect(result.current.wholeFileMatches).toBe(2));

      expect(worker.readyMadeToIndices).toHaveBeenLastCalledWith('notBackOver3y', 'ann', NOW);
      expect(worker.filterToIndices).toHaveBeenLastCalledWith('ann', new Set());
      expect(result.current.wholeFilePending).toBe(false);
    }
  );

  it('should hold the page for the sizes until they are there', async () => {
    const { result } = setup({ selected: null });
    expect(result.current.readyMadePending).toBe(true);
    await waitFor(() => expect(result.current.readyMadePending).toBe(false));
    expect(result.current.readyMadeCounts).toEqual(COUNTS);
  });

  it('should not hold it after a failure, nor when nobody asks for sizes', async () => {
    worker.readyMadeCounts.mockResolvedValue(null);
    const { result } = setup({ selected: null });
    await waitFor(() => expect(result.current.readyMadePending).toBe(false));

    const { result: plain } = renderHook(() =>
      useAccountFiltering({ fileHash: 'a', accountCount: 50, filters: NOT_BACK })
    );
    expect(plain.current.readyMadePending).toBe(false);
  });

  it('should stop holding it for a slow engine, and still take the sizes later', async () => {
    vi.useFakeTimers();
    try {
      const sizes = deferred<ReadyMadeCounts>();
      worker.readyMadeCounts.mockReturnValue(sizes.promise);
      const { result } = setup({ selected: null });
      await act(async () => vi.advanceTimersByTime(900));
      expect(result.current.readyMadePending).toBe(true);
      await act(async () => vi.advanceTimersByTime(200));
      expect(result.current.readyMadePending).toBe(false);

      await act(async () => sizes.resolve(COUNTS));
      expect(result.current.readyMadeCounts).toEqual(COUNTS);
      expect(result.current.readyMadePending).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
