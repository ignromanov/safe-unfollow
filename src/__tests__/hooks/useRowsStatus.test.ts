import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MARKS_WAIT_MS, useRowsStatus } from '@/hooks/useRowsStatus';
import type { ListStatus } from '@/hooks/useAccountFiltering';

describe('useRowsStatus', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const start = (listStatus: ListStatus, marksPending: boolean) =>
    renderHook(props => useRowsStatus(props.listStatus, props.marksPending), {
      initialProps: { listStatus, marksPending },
    });

  it('holds the rows back until the marks are known', () => {
    const { result, rerender } = start('ready', true);
    expect(result.current).toBe('loading');

    rerender({ listStatus: 'ready', marksPending: false });
    expect(result.current).toBe('ready');
  });

  it.each(['loading', 'refreshing', 'ready', 'error'] as const)(
    'changes nothing without marks to wait for: %s',
    listStatus => {
      expect(start(listStatus, false).result.current).toBe(listStatus);
    }
  );

  it('never hides a failed list', () => {
    expect(start('error', true).result.current).toBe('error');
  });

  it('gives up on marks that never come', () => {
    const { result } = start('ready', true);

    act(() => vi.advanceTimersByTime(MARKS_WAIT_MS - 1));
    expect(result.current).toBe('loading');
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe('ready');
  });
});
