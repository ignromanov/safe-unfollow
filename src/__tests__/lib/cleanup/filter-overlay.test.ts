import { describe, expect, it } from 'vitest';

import { applyHiddenIndicesOverlay } from '@/lib/cleanup/filter-overlay';

describe('applyHiddenIndicesOverlay', () => {
  it('preserves null sentinel unchanged when hiddenIndices is empty', () => {
    expect(applyHiddenIndicesOverlay(null, 1_000_000, new Set())).toBeNull();
  });

  it('returns the exact same array reference when nothing is hidden', () => {
    const indices = [2, 4, 6];
    expect(applyHiddenIndicesOverlay(indices, 10, new Set())).toBe(indices);
  });

  it('filters hidden indices from a concrete array while preserving existing order', () => {
    expect(applyHiddenIndicesOverlay([0, 1, 2, 3, 4], 5, new Set([1, 3]))).toEqual([0, 2, 4]);
    expect(applyHiddenIndicesOverlay([4, 3, 2, 1, 0], 5, new Set([1, 3]))).toEqual([4, 2, 0]);
  });

  it('builds a filtered array from 0..totalCount-1 when indices is null', () => {
    expect(applyHiddenIndicesOverlay(null, 5, new Set([1, 3]))).toEqual([0, 2, 4]);
  });

  it('handles empty datasets and all-hidden lists cleanly', () => {
    expect(applyHiddenIndicesOverlay(null, 0, new Set([0]))).toEqual([]);
    expect(applyHiddenIndicesOverlay([0, 1], 2, new Set([0, 1]))).toEqual([]);
    expect(applyHiddenIndicesOverlay(null, 2, new Set([0, 1]))).toEqual([]);
  });
});
