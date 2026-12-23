import type { BadgeKey } from '@/core/types';
import type { CountsStatus } from '@/hooks/useBadgeCounts';
import { useResultsSelection } from '@/hooks/useResultsSelection';
import { hasReaderActed } from '@/lib/results/reader-acted';
import { useAppStore } from '@/lib/store';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const counts = { notFollowingBack: 150 } as Record<BadgeKey, number>;

// Each test uses its own hash: the "reader acted" memory lives as long as the module.
const open = (fileHash: string) => renderHook(() => useResultsSelection(fileHash, counts, 'ready'));

describe('useResultsSelection', () => {
  beforeEach(() => {
    useAppStore.setState({ filters: new Set<BadgeKey>() });
  });

  it('does not write the default to the store', () => {
    const { result } = open('untouched');

    expect(result.current.filters).toEqual(new Set(['notFollowingBack']));
    expect(useAppStore.getState().filters.size).toBe(0);
  });

  it('keeps the same filters set across renders', () => {
    const { result, rerender } = open('stable');
    const first = result.current.filters;

    rerender();

    expect(result.current.filters).toBe(first);
  });

  it('remembers everyone for this file across a remount', () => {
    const first = open('chosen');
    act(() => first.result.current.setFilters(new Set()));
    expect(first.result.current.filters.size).toBe(0);
    first.unmount();

    const { result } = open('chosen');

    expect(result.current.filters.size).toBe(0);
    expect(result.current.isDefault).toBe(false);
  });

  it('starts from the default for another file', () => {
    const first = open('file-a');
    act(() => first.result.current.setFilters(new Set()));
    first.unmount();

    const { result } = open('file-b');

    expect(result.current.isDefault).toBe(true);
    expect(result.current.filters).toEqual(new Set(['notFollowingBack']));
  });

  it('ends on everyone when the counts arrive with an empty default list', () => {
    const { result, rerender } = renderHook(
      ({ status, value }: { status: CountsStatus; value: Record<BadgeKey, number> }) =>
        useResultsSelection('zero', value, status),
      { initialProps: { status: 'loading', value: {} as Record<BadgeKey, number> } }
    );
    expect(result.current.ready).toBe(false);

    rerender({ status: 'ready', value: { notFollowingBack: 0 } as Record<BadgeKey, number> });

    expect(result.current).toMatchObject({ ready: true, isDefault: true });
    expect(result.current.filters.size).toBe(0);
  });

  // A press on a control that is already on screen must not count before we know what is open.
  it('takes no choice until it is known which list is open', () => {
    const record = vi.fn();
    const { result } = renderHook(() => useResultsSelection('early', counts, 'loading'));

    act(() => result.current.setFilters(new Set<BadgeKey>(['unfollowed']), record));

    expect(record).not.toHaveBeenCalled();
    expect(useAppStore.getState().filters.size).toBe(0);
    expect(hasReaderActed('early')).toBe(false);
  });

  it('writes a chosen filter to the store', () => {
    const { result } = open('writes');

    act(() => result.current.setFilters(new Set<BadgeKey>(['unfollowed'])));

    expect(useAppStore.getState().filters).toEqual(new Set(['unfollowed']));
    expect(result.current.filters).toEqual(new Set(['unfollowed']));
  });
});
