import type { BadgeKey } from '@/core/types';
import { useReadyMadeSelection } from '@/hooks/useReadyMadeSelection';
import { forgetReturn, rememberReturn } from '@/lib/cleanup/open-list';
import { act, renderHook } from '@testing-library/react';
import { StrictMode, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** The hook over a plain selection. `taken: false` is a page that does not know its list yet. */
function setup({
  taken = true,
  stored = 'notFollowingBack',
  fileHash: opened = 'a',
  strict = false,
}: { taken?: boolean; stored?: BadgeKey; fileHash?: string; strict?: boolean } = {}) {
  return renderHook(
    ({ fileHash }: { fileHash: string }) => {
      const [filters, setStored] = useState(new Set<BadgeKey>([stored]));
      const readyMade = useReadyMadeSelection({
        fileHash,
        filters,
        setFilters: (next, record) => {
          if (!taken) return;
          record?.();
          setStored(next);
        },
      });
      return { filters, ...readyMade };
    },
    { initialProps: { fileHash: opened }, wrapper: strict ? StrictMode : undefined }
  );
}

describe('useReadyMadeSelection', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: 1000 });
  });
  afterEach(() => {
    vi.useRealTimers();
    forgetReturn();
  });

  it('should open the parent together with the list', () => {
    const { result } = setup();
    const record = vi.fn();
    act(() => result.current.openReadyMade('followedLast30d', record));
    expect(result.current.selected).toBe('followedLast30d');
    expect(result.current.filters).toEqual(new Set(['following']));
    expect(record).toHaveBeenCalledTimes(1);
  });

  it('should close on any choice of filters, and stay closed when the parent comes back', () => {
    const { result } = setup();
    act(() => result.current.openReadyMade('notBackOver3y'));
    act(() => result.current.setFilters(new Set(['mutuals'])));
    expect(result.current.selected).toBeNull();
    act(() => result.current.setFilters(new Set(['notFollowingBack'])));
    expect(result.current.selected).toBeNull();
  });

  it('should close when the parent itself is chosen', () => {
    const { result } = setup();
    act(() => result.current.openReadyMade('notBackOver3y'));
    act(() => result.current.setFilters(new Set(['notFollowingBack'])));
    expect(result.current.selected).toBeNull();
  });

  it('should open nothing when the choice is not taken', () => {
    const { result } = setup({ taken: false });
    act(() => result.current.openReadyMade('notBackOver3y'));
    expect(result.current.selected).toBeNull();
  });

  it('should forget the list with the file', () => {
    const { result, rerender } = setup();
    act(() => result.current.openReadyMade('notBackOver3y'));
    rerender({ fileHash: 'b' });
    expect(result.current.selected).toBeNull();
    rerender({ fileHash: 'a' });
    expect(result.current.selected).toBeNull();
  });

  it.each([true, false])('opens the list again after the queue (StrictMode: %s)', strict => {
    rememberReturn('a', 'followedOver5y');
    const first = setup({ stored: 'following', strict });
    expect(first.result.current.selected).toBe('followedOver5y');
    act(() => first.result.current.setFilters(new Set(['mutuals'])));
    first.unmount();
    expect(setup({ stored: 'following', strict }).result.current.selected).toBeNull();
  });

  it('does not open it on another file', () => {
    rememberReturn('a', 'followedOver5y');
    expect(setup({ stored: 'following', fileHash: 'b' }).result.current.selected).toBeNull();
  });

  it('should read the clock once per file', () => {
    const { result, rerender } = setup();
    vi.setSystemTime(5000);
    rerender({ fileHash: 'a' });
    expect(result.current.now).toBe(1000);
    rerender({ fileHash: 'b' });
    expect(result.current.now).toBe(5000);
  });
});
