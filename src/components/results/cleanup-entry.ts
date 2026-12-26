import type { UseCleanupQueueResult } from '@/hooks/useCleanupQueue';

/**
 * What the action row knows about the queue. `loading`: the answer is coming, so the button's
 * place is held. `null`: there is no queue to offer (`/sample`, or it could not be read).
 */
export type CleanupEntry =
  { queueTotal: number; processed: number; allReviewed: boolean } | 'loading' | null;

export function cleanupEntryOf(
  enabled: boolean,
  cleanup: Pick<
    UseCleanupQueueResult,
    'isReady' | 'loadFailed' | 'queueTotal' | 'queueProcessedCount' | 'currentCandidate'
  >
): CleanupEntry {
  if (!enabled || cleanup.loadFailed) return null;
  if (!cleanup.isReady) return 'loading';
  return {
    queueTotal: cleanup.queueTotal,
    processed: cleanup.queueProcessedCount,
    allReviewed: cleanup.currentCandidate === null,
  };
}
