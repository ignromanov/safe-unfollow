import type { BadgeKey } from '@/core/types';
import type { UseCleanupQueueResult } from '@/hooks/useCleanupQueue';
import type { ReadyMadeCounts, ReadyMadeId } from '@/lib/results/ready-made';

/**
 * What the action row knows about the queue. `loading`: the answer is coming, so the button's
 * place is held. `null`: there is no queue to offer (`/sample`, or it could not be read).
 */
export type CleanupEntry =
  { queueTotal: number; processed: number; allReviewed: boolean } | 'loading' | null;

/** How many people the queue of the open list will hold; `null` when that is not known. */
export function queueSizeOf(
  readyMade: ReadyMadeId | null,
  readyMadeCounts: ReadyMadeCounts | null,
  filterCounts: Record<BadgeKey, number>
): number | null {
  if (readyMade === null) return filterCounts.notFollowingBack;
  return readyMadeCounts?.[readyMade] ?? null;
}

export function cleanupEntryOf(
  enabled: boolean,
  cleanup: Pick<
    UseCleanupQueueResult,
    | 'isReady'
    | 'queueReady'
    | 'loadFailed'
    | 'queueTotal'
    | 'queueProcessedCount'
    | 'currentCandidate'
  >,
  listSize: number | null
): CleanupEntry {
  if (!enabled || cleanup.loadFailed) return null;
  if (!cleanup.isReady) return 'loading';
  // The marks are known, only the people of another list are being read. `loading` would take the
  // rows off the screen on every press between lists.
  if (!cleanup.queueReady) {
    return listSize === null ? null : { queueTotal: listSize, processed: 0, allReviewed: false };
  }
  return {
    queueTotal: cleanup.queueTotal,
    processed: cleanup.queueProcessedCount,
    allReviewed: cleanup.currentCandidate === null,
  };
}
