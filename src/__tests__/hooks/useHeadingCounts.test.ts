import type { BadgeKey } from '@/core/types';
import { useHeadingCounts } from '@/hooks/useHeadingCounts';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

type Options = Parameters<typeof useHeadingCounts>[0];

const parent: Options = {
  filters: new Set<BadgeKey>(['notFollowingBack']),
  counts: { notFollowingBack: 150 } as Record<BadgeKey, number>,
  readyMade: null,
  readyMadeCounts: { notBackOver3y: 64 },
  totalCount: 1180,
  query: '',
  shown: 150,
  settled: true,
  failed: false,
};
const opened: Options = { ...parent, readyMade: 'notBackOver3y' };

describe('useHeadingCounts with a ready-made list', () => {
  it('should take the size of the button at once, before the rows are there', () => {
    const seen: (number | null)[] = [];
    const { rerender } = renderHook(
      (props: Options) => {
        const result = useHeadingCounts(props);
        seen.push(result.count);
        return result;
      },
      { initialProps: parent }
    );
    seen.length = 0;
    rerender({ ...opened, settled: false });
    rerender({ ...opened, shown: 64 });
    expect(new Set(seen)).toEqual(new Set([64]));
  });

  it('should count the matches of a search within it', () => {
    const { result } = renderHook(() => useHeadingCounts({ ...opened, query: 'an', shown: 12 }));
    expect(result.current).toEqual({ filterCount: 1, count: 64, matches: 12 });
  });

  it('should not lend the matches of the parent to it', () => {
    const { result, rerender } = renderHook((props: Options) => useHeadingCounts(props), {
      initialProps: { ...parent, query: 'an', shown: 40 },
    });
    expect(result.current.matches).toBe(40);
    rerender({ ...opened, query: 'an', shown: 40, settled: false });
    expect(result.current.matches).toBeNull();
  });
});
