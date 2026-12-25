import type { ListId } from '@/components/results/list-visuals';
import type { BadgeKey } from '@/core/types';
import { useAccountFiltering } from '@/hooks/useAccountFiltering';
import { useFilterWorker } from '@/hooks/useFilterWorker';
import { useListChoices } from '@/hooks/useListChoices';
import { analytics } from '@/lib/analytics';
import { resultKeyOf } from '@/lib/stats/filter-session';
import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Only the engine is a stub: the debounce and the list choices are the real ones.
vi.mock('@/hooks/useFilterWorker');

const DEBOUNCE_MS = 300;

describe('useAccountFiltering when the search is emptied', () => {
  const filterToIndices = vi.fn(async (query: string, badges: Set<BadgeKey>) =>
    query === '' ? [badges.has('mutuals') ? 20 : 10, 30] : query === 'ann' ? [1] : [2]
  );
  let renders: Array<{ query: string; status: string; key: string | null; rows: unknown }>;

  const setup = () =>
    renderHook(() => {
      const [filters, setFilters] = useState(() => new Set<BadgeKey>(['notFollowingBack']));
      const filtering = useAccountFiltering({ fileHash: 'hash', accountCount: 50, filters });
      const choices = useListChoices({
        filters,
        setFilters: next => setFilters(next),
        setQuery: filtering.setQuery,
        trackAction: () => {},
        landOnHeading: () => {},
      });
      renders.push({
        query: filtering.query,
        status: filtering.listStatus,
        key: filtering.resultKey,
        rows: filtering.filteredIndices,
      });
      return { ...filtering, ...choices };
    });
  const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

  /** "ann" is typed and answered; what is recorded and asked from here on is the reader's next act. */
  const searched = async () => {
    const view = setup();
    await wait(0);
    act(() => view.result.current.setQuery('ann'));
    await wait(DEBOUNCE_MS);
    expect(view.result.current).toMatchObject({ listStatus: 'ready', filteredIndices: [1] });
    renders = [];
    filterToIndices.mockClear();
    return view;
  };
  const readyRenders = () => renders.filter(r => r.status === 'ready');
  const askedFor = () => filterToIndices.mock.calls.map(([query]) => query);

  beforeEach(() => {
    vi.useFakeTimers();
    renders = [];
    vi.mocked(useFilterWorker).mockReturnValue({
      filterToIndices,
      candidateCounts: vi.fn().mockResolvedValue(null),
      isReady: true,
      hasError: false,
      retry: vi.fn(),
    } as never);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each<[ListId, BadgeKey[], number[] | null]>([
    ['mutuals', ['mutuals'], [20, 30]],
    ['all', [], null],
  ])('never calls the old search ready after choosing %s', async (list, filters, rows) => {
    const { result } = await searched();

    act(() => result.current.chooseList(list));
    await wait(0);

    // Answered without waiting for the debounce, and never with the old rows or key.
    expect(result.current).toMatchObject({ query: '', listStatus: 'ready', filteredIndices: rows });
    await wait(DEBOUNCE_MS * 2);
    expect(readyRenders().length).toBeGreaterThan(0);
    for (const render of readyRenders()) {
      expect(render).toMatchObject({ key: resultKeyOf(filters, ''), rows });
    }
    expect(askedFor()).not.toContain('ann');
  });

  it('never calls the old search ready after the empty list is reset', async () => {
    const { result } = await searched();

    act(() => result.current.resetAll());
    await wait(DEBOUNCE_MS * 2);

    expect(readyRenders().length).toBeGreaterThan(0);
    for (const render of readyRenders()) {
      expect(render).toMatchObject({ key: resultKeyOf([], ''), rows: null });
    }
    expect(askedFor()).toEqual([]);
  });

  it('shows the whole list as soon as the search is cleared', async () => {
    const { result } = await searched();

    act(() => result.current.setQuery(''));
    await wait(0);

    expect(result.current).toMatchObject({ listStatus: 'ready', filteredIndices: [10, 30] });
    for (const render of readyRenders()) expect(render.rows).toEqual([10, 30]);
    await wait(DEBOUNCE_MS * 2);
    expect(askedFor()).toEqual(['']);
  });

  it.each([
    ['a new letter', 'b', [2]],
    ['the same text', 'ann', [1]],
  ])('does not bring the old text back when %s follows the clearing', async (_, text, rows) => {
    const { result } = await searched();

    act(() => result.current.setQuery(''));
    await wait(100);
    act(() => result.current.setQuery(text));
    await wait(DEBOUNCE_MS - 1);

    // Still the whole list: the new text waits for its own debounce.
    expect(askedFor()).toEqual(['']);
    expect(result.current.filteredIndices).toEqual([10, 30]);

    await wait(1);
    expect(askedFor()).toEqual(['', text]);
    expect(result.current).toMatchObject({ listStatus: 'ready', filteredIndices: rows });
  });

  it('still waits 300 ms for text, and reports it once', async () => {
    const report = vi.spyOn(analytics, 'searchPerform').mockImplementation(() => {});
    const { result } = setup();
    await wait(0);
    filterToIndices.mockClear();

    act(() => result.current.setQuery('an'));
    await wait(200);
    act(() => result.current.setQuery('ann'));
    await wait(DEBOUNCE_MS - 1);
    expect(askedFor()).toEqual([]);
    await wait(1);

    expect(askedFor()).toEqual(['ann']);
    act(() => result.current.chooseList('mutuals'));
    await wait(DEBOUNCE_MS * 2);
    expect(report).toHaveBeenCalledOnce();
  });
});
