import { CleanupInvite } from '@/components/cleanup/CleanupInvite';
import { CleanupReturnSheet } from '@/components/cleanup/CleanupReturnSheet';
import { MarkFilterChips, MarkedListControls } from '@/components/cleanup/MarkedControls';
import type { UseCleanupQueueResult } from '@/hooks/useCleanupQueue';
import { openProSheet } from '@/lib/pro/pro-sheet-opener';

/** Under the account list: the way into the cleanup queue's own page. */
export function ResultsCleanupInvite({
  enabled,
  cleanup,
}: {
  enabled: boolean;
  cleanup: UseCleanupQueueResult;
}) {
  if (!enabled || !cleanup.isReady) return null;
  return (
    <CleanupInvite
      queueTotal={cleanup.queueTotal}
      queueProcessedCount={cleanup.queueProcessedCount}
      allReviewed={cleanup.currentCandidate === null}
      quota={cleanup.quota}
    />
  );
}

/** The list card header's controls: show marked rows, turn paused questions back on. */
export function ResultsMarkedListControls({
  enabled,
  cleanup,
}: {
  enabled: boolean;
  cleanup: UseCleanupQueueResult;
}) {
  if (!enabled) return null;
  return (
    <MarkedListControls
      countsByState={cleanup.countsByState}
      hideProcessed={cleanup.hideProcessed}
      onToggleHideProcessed={cleanup.setHideProcessed}
      askPaused={cleanup.askPaused}
      onResumeAsk={cleanup.resumeAsk}
    />
  );
}

export function ResultsMarkFilterChips({
  enabled,
  cleanup,
}: {
  enabled: boolean;
  cleanup: UseCleanupQueueResult;
}) {
  if (!enabled) return null;
  return (
    <MarkFilterChips
      countsByState={cleanup.countsByState}
      shownMarkStates={cleanup.shownMarkStates}
      onToggleMarkState={cleanup.toggleMarkState}
    />
  );
}

/**
 * The return question. Pro opens over it rather than instead of it: closing Pro lands the reader
 * back on the same question, now answerable if they bought (`openReturnPro`).
 */
export function ResultsCleanupModals({
  enabled,
  cleanup,
}: {
  enabled: boolean;
  cleanup: UseCleanupQueueResult;
}) {
  if (!enabled) return null;

  return (
    <CleanupReturnSheet
      pendingReturn={cleanup.pendingReturn}
      quota={cleanup.quota}
      onAction={(username, action, source) => {
        void cleanup.applyAction(username, action, source);
      }}
      onDismiss={cleanup.dismissReturn}
      onUpgrade={() => {
        cleanup.keepReturnAcrossCheckout();
        openProSheet('quota', undefined, cleanup.quota.freeLimit);
      }}
      onPause={cleanup.pauseAsk}
    />
  );
}
