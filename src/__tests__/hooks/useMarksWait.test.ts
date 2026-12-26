import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CleanupEntry } from '@/components/results/cleanup-entry';
import { MARKS_WAIT_MS, useMarksWait } from '@/hooks/useMarksWait';
import type { ListStatus } from '@/hooks/useAccountFiltering';

const QUEUE: CleanupEntry = { queueTotal: 3, processed: 1, allReviewed: false };

describe('useMarksWait', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const start = (listStatus: ListStatus, entry: CleanupEntry) =>
    renderHook(props => useMarksWait(props.listStatus, props.entry), {
      initialProps: { listStatus, entry },
    });

  it('holds the rows back until the marks are known', () => {
    const { result, rerender } = start('ready', 'loading');
    expect(result.current).toEqual({ rowsStatus: 'loading', cleanupEntry: 'loading' });

    rerender({ listStatus: 'ready', entry: QUEUE });
    expect(result.current).toEqual({ rowsStatus: 'ready', cleanupEntry: QUEUE });
  });

  it.each(['loading', 'refreshing', 'ready', 'error'] as const)(
    'changes nothing without marks to wait for: %s',
    listStatus => {
      expect(start(listStatus, null).result.current).toEqual({
        rowsStatus: listStatus,
        cleanupEntry: null,
      });
    }
  );

  it('never hides a failed list', () => {
    expect(start('error', 'loading').result.current.rowsStatus).toBe('error');
  });

  it('gives up on marks that never come, for the rows and the button together', () => {
    const { result } = start('ready', 'loading');

    act(() => vi.advanceTimersByTime(MARKS_WAIT_MS - 1));
    expect(result.current).toEqual({ rowsStatus: 'loading', cleanupEntry: 'loading' });
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toEqual({ rowsStatus: 'ready', cleanupEntry: null });
  });

  it('takes an answer that comes after the wait', () => {
    const { result, rerender } = start('ready', 'loading');
    act(() => vi.advanceTimersByTime(MARKS_WAIT_MS));

    rerender({ listStatus: 'ready', entry: QUEUE });

    expect(result.current).toEqual({ rowsStatus: 'ready', cleanupEntry: QUEUE });
  });
});
