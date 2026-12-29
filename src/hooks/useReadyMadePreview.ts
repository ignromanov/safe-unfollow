import type { ReadyMadeCounts, ReadyMadeId } from '@/lib/results/ready-made';
import { FREE_READY_MADE_NAMES, lockedListSize } from '@/lib/results/ready-made-lock';
import { useMemo } from 'react';

/**
 * The rows to draw, cut to the free names in a locked ready-made list. `lockedSize` is set only
 * when something was cut: a search that finds no more than the free names hides nothing.
 */
export function useReadyMadePreview({
  readyMade,
  counts,
  hasPro,
  indices,
}: {
  /** The list the rows are of. */
  readyMade: ReadyMadeId | null;
  counts: ReadyMadeCounts | null;
  hasPro: boolean;
  indices: number[] | null;
}): { indices: number[] | null; lockedSize: number | null } {
  const lockedSize = lockedListSize(readyMade, counts, hasPro);
  return useMemo(() => {
    if (lockedSize === null || indices === null || indices.length <= FREE_READY_MADE_NAMES) {
      return { indices, lockedSize: null };
    }
    return { indices: indices.slice(0, FREE_READY_MADE_NAMES), lockedSize };
  }, [lockedSize, indices]);
}
