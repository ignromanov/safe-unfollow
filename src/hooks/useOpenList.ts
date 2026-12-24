import type { BadgeKey } from '@/core/types';
import { useState } from 'react';
import { useBadgeCounts, type CountsStatus } from './useBadgeCounts';
import { useResultsSelection } from './useResultsSelection';

/** Stands in until it is known which list is open: nothing is filtered and none is named. */
const UNDECIDED = new Set<BadgeKey>();

/**
 * Which list is open, and the counts that decide it. Until `ready` the file hash is withheld
 * from the filtering hook: an answer for "everyone" computed meanwhile would be shown as the
 * previous list while the real one loads.
 */
export function useOpenList(fileHash: string) {
  const counts = useBadgeCounts(fileHash);

  // Once a file's first read has ended, reading again is a retry over a page that is already
  // open: it stays "failed" until numbers arrive, or the list would go back to a skeleton.
  const [settledFor, setSettledFor] = useState<string | null>(null);
  const reading = counts.countsStatus === 'loading';
  if (!reading && settledFor !== fileHash) setSettledFor(fileHash);
  const retryingCounts = reading && settledFor === fileHash;
  const countsStatus: CountsStatus = retryingCounts ? 'error' : counts.countsStatus;

  const selection = useResultsSelection(fileHash, counts.filterCounts, countsStatus);
  return {
    ...counts,
    ...selection,
    countsStatus,
    retryingCounts,
    filters: selection.ready ? selection.filters : UNDECIDED,
    filteringHash: selection.ready ? fileHash : null,
  };
}
