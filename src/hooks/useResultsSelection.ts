import type { BadgeKey } from '@/core/types';
import type { CountsStatus } from '@/hooks/useBadgeCounts';
import { hasReaderActed, markReaderActed } from '@/lib/results/reader-acted';
import { DEFAULT_LIST, resolveSelection, type ResultsSelection } from '@/lib/results/selection';
import { useAppStore } from '@/lib/store';
import { useCallback, useMemo } from 'react';

export function useResultsSelection(
  fileHash: string,
  filterCounts: Record<BadgeKey, number>,
  countsStatus: CountsStatus
): ResultsSelection & { setFilters: (next: Set<BadgeKey>, record?: () => void) => void } {
  const stored = useAppStore(s => s.filters);
  const setStoreFilters = useAppStore(s => s.setFilters);
  const acted = hasReaderActed(fileHash);
  const defaultCount = filterCounts[DEFAULT_LIST];

  // Memoized because filtering effects key on the identity of the filters set.
  const selection = useMemo(
    () => resolveSelection({ stored, acted, countsStatus, defaultCount }),
    [stored, acted, countsStatus, defaultCount]
  );

  // Every control chooses through here. Before the open list is known a press is not a
  // choice: it would be reported as the reader's arrival. `record` runs only if taken.
  const { ready } = selection;
  const setFilters = useCallback(
    (next: Set<BadgeKey>, record?: () => void) => {
      if (!ready) return;
      record?.();
      markReaderActed(fileHash);
      setStoreFilters(next);
    },
    [ready, fileHash, setStoreFilters]
  );

  return { ...selection, setFilters };
}
