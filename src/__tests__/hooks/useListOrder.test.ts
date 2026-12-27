import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { DateOrder } from '@/lib/filtering/date-sort';
import { useListOrder, type DateOrderEngine, type UseListOrderOptions } from '@/hooks/useListOrder';
import { filterTelemetry } from '@/lib/stats/filter-step-events';
import { logger } from '@/lib/logger';

type Sorted = { indices: number[]; dated: number };

/** An engine whose sorts are answered by hand, so a test can stand between the ask and the answer. */
function createEngine(hasDates = true) {
  const asked: {
    indices: number[] | null;
    order: DateOrder;
    by: string | null | undefined;
    answer: (sorted: Sorted) => void;
    fail: () => void;
  }[] = [];
  const engine: DateOrderEngine = {
    hasDates: vi.fn(async () => hasDates),
    sortByDate: (indices, order, by) =>
      new Promise((resolve, reject) => {
        asked.push({ indices, order, by, answer: resolve, fail: () => reject(new Error('gone')) });
      }),
  };
  const reply = (sorted: Sorted) => act(async () => asked.at(-1)!.answer(sorted));
  const fail = () => act(async () => asked.at(-1)!.fail());
  return { engine, asked, reply, fail };
}

const LIST = [2, 5, 9];

function setup(overrides: Partial<UseListOrderOptions> = {}) {
  const base: UseListOrderOptions = {
    fileHash: 'file',
    indices: LIST,
    totalCount: 10,
    listStatus: 'ready',
    dateZones: { following: 'local' },
    engine: createEngine().engine,
    datesOffered: true,
    datesAllowed: true,
    ...overrides,
  };
  const view = renderHook((props: UseListOrderOptions) => useListOrder(props), {
    initialProps: base,
  });
  return {
    ...view,
    /** Lets the date probe land; every list asks it. */
    settle: () => act(async () => {}),
    change: (next: Partial<UseListOrderOptions>) => {
      Object.assign(base, next);
      view.rerender({ ...base });
    },
  };
}

describe('useListOrder', () => {
  let sent: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.restoreAllMocks();
    sent = vi.spyOn(filterTelemetry, 'sort').mockImplementation(() => {});
    vi.spyOn(logger, 'error').mockImplementation(() => {});
  });

  describe('by name', () => {
    it('opens A to Z with the very list it was given', async () => {
      const { result, settle } = setup();
      await settle();
      expect(result.current.order).toBe('az');
      expect(result.current.orderedIndices).toBe(LIST);
    });

    it('turns the list round for Z to A', async () => {
      const { result, settle } = setup();
      await settle();
      act(() => result.current.choose('za'));
      expect(result.current.order).toBe('za');
      expect(result.current.orderedIndices).toEqual([9, 5, 2]);
    });

    it('turns "Everyone in this file" round too, which comes as null', async () => {
      const { result, settle } = setup({ indices: null, totalCount: 4 });
      await settle();
      act(() => result.current.choose('za'));
      expect(result.current.orderedIndices).toEqual([3, 2, 1, 0]);
    });
  });

  describe('by date', () => {
    it('shows the sorted rows once they come, and the old ones until then', async () => {
      const { engine, asked, reply } = createEngine();
      const { result, settle } = setup({ engine });
      await settle();

      act(() => result.current.choose('newest'));
      expect(asked).toMatchObject([{ indices: LIST, order: 'newest' }]);
      expect(result.current).toMatchObject({
        order: 'newest',
        rowsOrder: 'az',
        orderedIndices: LIST,
        listStatus: 'refreshing',
        pending: true,
      });

      await reply({ indices: [5, 9, 2], dated: 3 });
      expect(result.current).toMatchObject({
        order: 'newest',
        rowsOrder: 'newest',
        orderedIndices: [5, 9, 2],
        listStatus: 'ready',
        pending: false,
        undatedAtEnd: false,
      });
    });

    it('sorts again when the list names another date', async () => {
      const { engine, asked, reply } = createEngine();
      const { result, settle, change } = setup({ engine });
      await settle();
      act(() => result.current.choose('oldest'));
      await reply({ indices: [5, 9, 2], dated: 3 });
      change({ dateBadge: 'following' });
      expect(asked.map(a => a.by)).toEqual([null, 'following']);
      expect(result.current.pending).toBe(true);
    });

    it('leaves the last list in its own order while the next one is fetched', async () => {
      const { engine, asked, reply } = createEngine();
      const { result, settle, change } = setup({ engine });
      await settle();
      act(() => result.current.choose('oldest'));
      await reply({ indices: [5, 9, 2], dated: 3 });

      // The reader opened a part: its date is known at once, its rows are not.
      change({ dateBadge: 'following', listStatus: 'refreshing' });
      expect(asked).toHaveLength(1);
      expect(result.current.orderedIndices).toEqual([5, 9, 2]);

      change({ indices: [2, 9], listStatus: 'ready' });
      expect(asked).toHaveLength(2);
      expect(asked[1]).toMatchObject({ indices: [2, 9], by: 'following' });
    });

    it('says when rows without a date are at the end', async () => {
      const { engine, reply } = createEngine();
      const { result, settle } = setup({ engine });
      await settle();
      act(() => result.current.choose('oldest'));
      await reply({ indices: [9, 2, 5], dated: 1 });
      expect(result.current.undatedAtEnd).toBe(true);
    });

    it('keeps the order for the next list, with the last rows on screen while it sorts', async () => {
      const { engine, asked, reply } = createEngine();
      const { result, settle, change } = setup({ engine });
      await settle();
      act(() => result.current.choose('newest'));
      await reply({ indices: [5, 9, 2], dated: 3 });

      change({ indices: [1, 3] });
      expect(result.current.orderedIndices).toEqual([5, 9, 2]);
      expect(asked.at(-1)).toMatchObject({ indices: [1, 3], order: 'newest' });
      await reply({ indices: [3, 1], dated: 2 });
      expect(result.current.orderedIndices).toEqual([3, 1]);
    });

    it('drops the answer for a list that is no longer open', async () => {
      const { engine, asked, reply } = createEngine();
      const { result, settle, change } = setup({ engine });
      await settle();
      act(() => result.current.choose('newest'));
      change({ indices: [1, 3] });
      await act(async () => asked[0]!.answer({ indices: [5, 9, 2], dated: 3 }));
      expect(result.current.pending).toBe(true);
      await reply({ indices: [3, 1], dated: 2 });
      expect(result.current.orderedIndices).toEqual([3, 1]);
    });

    it('shows a list without dates A to Z, and goes back to the order on one that has them', async () => {
      const { engine, reply } = createEngine();
      const { result, settle, change } = setup({ engine });
      await settle();
      act(() => result.current.choose('newest'));
      await reply({ indices: [5, 9, 2], dated: 3 });

      const undated = [1, 3];
      change({ indices: undated });
      await reply({ indices: [1, 3], dated: 0 });
      expect(result.current).toMatchObject({ order: 'az', undatedAtEnd: false });
      expect(result.current.orderedIndices).toBe(undated);

      change({ indices: LIST });
      await reply({ indices: [5, 9, 2], dated: 3 });
      expect(result.current.order).toBe('newest');
    });

    it('stays A to Z when the sort fails', async () => {
      const { engine, fail } = createEngine();
      const { result, settle } = setup({ engine });
      await settle();
      act(() => result.current.choose('newest'));
      await fail();
      expect(result.current).toMatchObject({ order: 'az', pending: false, listStatus: 'ready' });
      expect(result.current.orderedIndices).toBe(LIST);
    });

    it('goes back to A to Z when the reader may not use it any more', async () => {
      const { engine, reply } = createEngine();
      const { result, settle, change } = setup({ engine });
      await settle();
      act(() => result.current.choose('newest'));
      await reply({ indices: [5, 9, 2], dated: 3 });
      change({ datesAllowed: false });
      expect(result.current).toMatchObject({ order: 'az', pending: false });
      expect(result.current.orderedIndices).toBe(LIST);
    });

    it('never sorts the null of a list that has no answer yet', async () => {
      const { engine, asked, reply } = createEngine();
      const { result, settle, change } = setup({ engine });
      await settle();
      act(() => result.current.choose('newest'));
      await reply({ indices: [5, 9, 2], dated: 3 });

      for (const listStatus of ['loading', 'error'] as const) {
        change({ indices: null, listStatus });
        await settle();
        expect(asked).toHaveLength(1);
        expect(result.current.listStatus).toBe(listStatus);
      }
    });
  });

  it('does not show the whole file while the first answer after a wait is sorted', async () => {
    const { engine, reply } = createEngine();
    const { result, settle, change } = setup({ engine });
    await settle();
    act(() => result.current.choose('newest'));
    await reply({ indices: [5, 9, 2], dated: 3 });
    change({ indices: null, listStatus: 'loading' });
    expect(result.current.order).toBe('newest');
    change({ indices: [1, 3], listStatus: 'ready' });
    expect(result.current).toMatchObject({ pending: true, orderedIndices: [5, 9, 2] });
    await settle();
  });

  describe('whether to offer the date orders', () => {
    it('offers them when a row of the list has a date', async () => {
      const { result } = setup();
      await waitFor(() => expect(result.current.hasDates).toBe(true));
    });

    it('does not when none has', async () => {
      const { result, settle } = setup({ engine: createEngine(false).engine });
      await settle();
      expect(result.current.hasDates).toBe(false);
    });

    it.each([
      ['on a page that has none', { datesOffered: false }],
      ['for a file with no dates', { dateZones: {} }],
      ['while the file is not read', { dateZones: null }],
      ['before an engine is up', { engine: null }],
    ])('does not %s', async (_, props) => {
      const { result, settle } = setup(props);
      await settle();
      expect(result.current.hasDates).toBe(false);
    });

    it('does not carry the answer over to the next list', async () => {
      const { result, settle, change } = setup();
      await settle();
      expect(result.current.hasDates).toBe(true);
      change({ indices: [1] });
      expect(result.current.hasDates).toBe(false);
      await settle();
    });
  });

  describe('what is counted', () => {
    it('counts an order when the list is in it, once', async () => {
      const { engine, reply } = createEngine();
      const { result, settle, change } = setup({ engine });
      await settle();
      act(() => result.current.choose('newest'));
      expect(sent).not.toHaveBeenCalled();
      await reply({ indices: [5, 9, 2], dated: 3 });
      expect(sent.mock.calls).toEqual([['newest']]);

      change({ indices: [1, 3] });
      await reply({ indices: [3, 1], dated: 2 });
      expect(sent).toHaveBeenCalledTimes(1);
    });

    it('counts the two orders by name, and A to Z only when it is picked', async () => {
      const { result, settle } = setup();
      await settle();
      expect(sent).not.toHaveBeenCalled();
      act(() => result.current.choose('za'));
      act(() => result.current.choose('az'));
      expect(sent.mock.calls).toEqual([['za'], ['az']]);
    });

    it('counts nothing for the order the list is already in', async () => {
      const { result, settle } = setup();
      await settle();
      act(() => result.current.choose('az'));
      expect(sent).not.toHaveBeenCalled();
    });

    it('counts nothing when the sort falls back to A to Z', async () => {
      const { engine, fail } = createEngine();
      const { result, settle } = setup({ engine });
      await settle();
      act(() => result.current.choose('newest'));
      await fail();
      expect(sent).not.toHaveBeenCalled();
    });
  });
});
