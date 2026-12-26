import type { BadgeKey } from '@/core/types';
import { resolveSelection } from '@/lib/results/selection';
import { describe, expect, it } from 'vitest';

const none = new Set<BadgeKey>();
const base = { stored: none, acted: false, countsStatus: 'ready' as const, defaultCount: 150 };

describe('resolveSelection', () => {
  it('keeps a stored filter over the default', () =>
    expect(resolveSelection({ ...base, stored: new Set(['unfollowed']) })).toEqual({
      filters: new Set(['unfollowed']),
      isDefault: false,
      ready: true,
    }));

  it('opens on not following back', () =>
    expect(resolveSelection(base)).toEqual({
      filters: new Set(['notFollowingBack']),
      isDefault: true,
      ready: true,
    }));

  it('opens on everyone when that list is empty', () =>
    expect(resolveSelection({ ...base, defaultCount: 0 })).toEqual({
      filters: none,
      isDefault: true,
      ready: true,
    }));

  it('shows everyone once the reader chose it', () =>
    expect(resolveSelection({ ...base, acted: true })).toEqual({
      filters: none,
      isDefault: false,
      ready: true,
    }));

  it('is not ready while counts load', () =>
    expect(
      resolveSelection({ ...base, countsStatus: 'loading', defaultCount: undefined }).ready
    ).toBe(false));

  it('still opens on the default when counts failed', () =>
    expect(resolveSelection({ ...base, countsStatus: 'error', defaultCount: undefined })).toEqual({
      filters: new Set(['notFollowingBack']),
      isDefault: true,
      ready: true,
    }));

  // Counts are not cleared between files, so a zero is only an answer once they are ready.
  it('does not trust a zero left over from counts that failed', () =>
    expect(resolveSelection({ ...base, countsStatus: 'error', defaultCount: 0 }).filters).toEqual(
      new Set(['notFollowingBack'])
    ));

  // Filtering keys on the identity of the set, so a recompute must not look like a new selection.
  it('hands out the same set for the default list and for everyone', () => {
    const loading = resolveSelection({
      ...base,
      countsStatus: 'loading',
      defaultCount: undefined,
    });
    expect(resolveSelection(base).filters).toBe(loading.filters);
    expect(resolveSelection({ ...base, defaultCount: 0 }).filters).toBe(
      resolveSelection({ ...base, defaultCount: 0 }).filters
    );
  });

  it('is ready with a stored filter while counts load', () =>
    expect(
      resolveSelection({
        ...base,
        stored: new Set(['unfollowed']),
        countsStatus: 'loading',
        defaultCount: undefined,
      }).ready
    ).toBe(true));
});
