/**
 * Applies the non-destructive "Hide marked" cleanup overlay on top of the
 * filtered/sorted account index list.
 *
 * Fast path: when hiding is disabled or no accounts in this file are marked,
 * returns `indices` unchanged so the `null` ("show all") sentinel is preserved
 * without allocating an array for 1M-account datasets.
 */
export function applyHiddenIndicesOverlay(
  indices: number[] | null,
  totalCount: number,
  hiddenIndices: ReadonlySet<number>,
  hideProcessed: boolean,
  sortOrder: 'asc' | 'desc'
): number[] | null {
  if (!hideProcessed || hiddenIndices.size === 0) {
    return indices;
  }

  if (indices !== null) {
    return indices.filter(index => !hiddenIndices.has(index));
  }

  if (totalCount <= 0) {
    return [];
  }

  const visible: number[] = [];
  if (sortOrder === 'desc') {
    for (let i = totalCount - 1; i >= 0; i--) {
      if (!hiddenIndices.has(i)) visible.push(i);
    }
  } else {
    for (let i = 0; i < totalCount; i++) {
      if (!hiddenIndices.has(i)) visible.push(i);
    }
  }
  return visible;
}
