import { CleanupInvite } from '@/components/cleanup/CleanupInvite';
import { CleanupReturnSheet } from '@/components/cleanup/CleanupReturnSheet';
import { MarkFilterChips, MarkedListControls } from '@/components/cleanup/MarkedControls';
import type { UseCleanupQueueResult } from '@/hooks/useCleanupQueue';
import { openProSheet } from '@/lib/pro/pro-sheet-opener';
import type { CleanupInviteSurface } from '@/lib/stats/cleanup-events';

/**
 * The way into the cleanup queue's own page: under the filters in the desktop sidebar, under the
 * list in the single column. The caller places it; `className` carries the breakpoint.
 */
export function ResultsCleanupInvite({
  enabled,
  cleanup,
  surface,
  className,
}: {
  enabled: boolean;
  cleanup: UseCleanupQueueResult;
  surface: CleanupInviteSurface;
  className?: string;
}) {
  if (!enabled || !cleanup.isReady) return null;
  return (
    <CleanupInvite
      className={className}
      surface={surface}
      queueTotal={cleanup.queueTotal}
      queueProcessedCount={cleanup.queueProcessedCount}
      allReviewed={cleanup.currentCandidate === null}
      quota={cleanup.quota}
      askPaused={cleanup.askPaused}
      onPauseAsk={cleanup.pauseAsk}
      onResumeAsk={cleanup.resumeAsk}
    />
  );
}

/** The list card header's control: show marked rows. */
export function ResultsMarkedListControls({
  enabled,
  countsByState,
  hideProcessed,
  onToggleHideProcessed,
}: {
  enabled: boolean;
  countsByState: UseCleanupQueueResult['countsByState'];
  hideProcessed: UseCleanupQueueResult['hideProcessed'];
  onToggleHideProcessed: UseCleanupQueueResult['setHideProcessed'];
}) {
  if (!enabled) return null;
  return (
    <MarkedListControls
      countsByState={countsByState}
      hideProcessed={hideProcessed}
      onToggleHideProcessed={onToggleHideProcessed}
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
      currentMark={
        cleanup.pendingReturn
          ? (cleanup.marks.get(cleanup.pendingReturn.username)?.state ?? null)
          : null
      }
      quota={cleanup.quota}
      saveFailed={cleanup.saveFailed}
      onAction={(username, action, source) => {
        void cleanup.applyAction(username, action, source);
      }}
      onDismiss={cleanup.dismissReturn}
      onUpgrade={() => {
        cleanup.keepReturnAcrossCheckout();
        openProSheet('quota', undefined, cleanup.quota.freeLimit);
      }}
      onPause={cleanup.pauseAsk}
      onRemoveMark={username => {
        void cleanup.undoMark(username).then(cleanup.dismissReturn);
      }}
    />
  );
}
