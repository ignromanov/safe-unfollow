/**
 * Applies the non-destructive "Hide marked" cleanup overlay on top of the
 * filtered account index list (in the order it is shown; `null` means all accounts, A to Z).
 *
 * Fast path: when no accounts in this file are marked,
 * returns `indices` unchanged so the `null` ("show all") sentinel is preserved
 * without allocating an array for 1M-account datasets.
 */
export function applyHiddenIndicesOverlay(
  indices: number[] | null,
  totalCount: number,
  hiddenIndices: ReadonlySet<number>
): number[] | null {
  if (hiddenIndices.size === 0) {
    return indices;
  }

  if (indices !== null) {
    return indices.filter(index => !hiddenIndices.has(index));
  }

  if (totalCount <= 0) {
    return [];
  }

  const visible: number[] = [];
  for (let i = 0; i < totalCount; i++) {
    if (!hiddenIndices.has(i)) visible.push(i);
  }
  return visible;
}
