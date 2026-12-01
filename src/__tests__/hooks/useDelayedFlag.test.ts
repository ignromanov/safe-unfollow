import { useDelayedFlag } from '@/hooks/useDelayedFlag';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('useDelayedFlag', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should stay false when active ends before the delay', () => {
    const seen: boolean[] = [];
    const { rerender } = renderHook(
      ({ active }) => {
        const flag = useDelayedFlag(active);
        seen.push(flag);
        return flag;
      },
      { initialProps: { active: true } }
    );

    act(() => vi.advanceTimersByTime(150));
    rerender({ active: false });
    act(() => vi.advanceTimersByTime(500));

    expect(seen).not.toContain(true);
  });

  it('should show after the delay and hold for the minimum', () => {
    const { result, rerender } = renderHook(({ active }) => useDelayedFlag(active), {
      initialProps: { active: true },
    });

    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(200));
    expect(result.current).toBe(true);

    act(() => vi.advanceTimersByTime(50));
    rerender({ active: false });
    act(() => vi.advanceTimersByTime(249));
    expect(result.current).toBe(true);

    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe(false);
  });

  it('should show immediately when immediate is set', () => {
    const { result } = renderHook(() => useDelayedFlag(true, { immediate: true }));

    expect(result.current).toBe(true);
  });
});
