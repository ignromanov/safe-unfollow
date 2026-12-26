import { act, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { AccountList } from '@/components/AccountList';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';

const list = vi.hoisted(() => ({ keyOf: undefined as ((index: number) => unknown) | undefined }));
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count, getItemKey }: { count: number; getItemKey?: typeof list.keyOf }) => {
    list.keyOf = getItemKey;
    return {
      getTotalSize: () => count * 92,
      getVirtualItems: () =>
        Array.from({ length: count }, (_, index) => ({ key: index, index, start: index * 92 })),
      measureElement: () => {},
      scrollToOffset: () => {},
    };
  },
}));

// Sorted by date, the rows on one screen come from all over the file. With room for fewer slices
// than there are rows, loading one threw out another that was on screen, and it never ended.
it('loads rows that sit far apart in the file once each, and then rests', async () => {
  const load = vi
    .spyOn(indexedDBService, 'getAccountsByRange')
    .mockImplementation(async (_hash, start, end) =>
      Array.from({ length: end - start }, (_, i) => ({ username: `u${start + i}`, badges: {} }))
    );
  const rows = Array.from({ length: 60 }, (_, i) => i * 1_000);

  render(
    <AccountList
      fileHash="scattered"
      accountCount={60_000}
      accountIndices={rows}
      hasLoadedData
      listStatus="ready"
      dateZones={null}
    />
  );
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 200));
  });

  expect(screen.getAllByText(/^@u\d+$/)).toHaveLength(60);
  expect(load).toHaveBeenCalledTimes(60);
});

// The virtualiser remembers each measured height under the row's key. Under the row's number, a tall
// row left its height to whichever account a new order put in its place: 30 px of empty list.
it('keeps the measured height with the account, not with the place in the list', () => {
  vi.spyOn(indexedDBService, 'getAccountsByRange').mockResolvedValue([]);
  const page = (rows: number[] | null) => (
    <AccountList
      fileHash="keys"
      accountCount={3}
      accountIndices={rows}
      hasLoadedData
      listStatus="ready"
      dateZones={null}
    />
  );
  const { rerender } = render(page([7, 8, 9]));
  expect([0, 1, 2].map(index => list.keyOf?.(index))).toEqual([7, 8, 9]);
  rerender(page([9, 7, 8]));
  expect([0, 1, 2].map(index => list.keyOf?.(index))).toEqual([9, 7, 8]);
  rerender(page(null));
  expect([0, 1, 2].map(index => list.keyOf?.(index))).toEqual([0, 1, 2]);
});
