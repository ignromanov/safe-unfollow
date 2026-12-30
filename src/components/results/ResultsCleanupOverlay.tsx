import { CleanupReturnSheet } from '@/components/cleanup/CleanupReturnSheet';
import { MarkFilterChips, MarkedListControls } from '@/components/cleanup/MarkedControls';
import type { UseCleanupQueueResult } from '@/hooks/useCleanupQueue';
import { openProSheet } from '@/lib/pro/pro-sheet-opener';
import { AskAfterProfileSwitch } from './AskAfterProfileSwitch';

/**
 * Under the rows: whether to ask what the reader did after a profile opened from the list. It
 * comes with the queue, so it is there only when the open list has someone to review; while
 * another list is read it stays, or it would blink on every press.
 */
export function ResultsAskSwitch({
  enabled,
  cleanup,
}: {
  enabled: boolean;
  cleanup: UseCleanupQueueResult;
}) {
  const nobody = cleanup.queueReady && cleanup.queueTotal === 0;
  if (!enabled || !cleanup.isReady || nobody) return null;
  return (
    <div className="mt-4">
      <AskAfterProfileSwitch
        on={cleanup.askPaused === 'none'}
        onChange={next => (next ? cleanup.resumeAsk() : cleanup.pauseAsk())}
      />
    </div>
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
