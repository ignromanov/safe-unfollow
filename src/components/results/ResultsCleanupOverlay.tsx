import { CleanupListBar } from '@/components/cleanup/CleanupListBar';
import { CleanupPaceDialog } from '@/components/cleanup/CleanupPaceDialog';
import { CleanupQueueCard } from '@/components/cleanup/CleanupQueueCard';
import { CleanupReturnSheet } from '@/components/cleanup/CleanupReturnSheet';
import type { DateZones } from '@/core/types';
import type { UseCleanupQueueResult } from '@/hooks/useCleanupQueue';
import { openProSheet } from '@/lib/pro/pro-sheet-opener';

export function ResultsCleanupCard({
  enabled,
  cleanup,
  dateZones,
}: {
  enabled: boolean;
  cleanup: UseCleanupQueueResult;
  dateZones: DateZones | null;
}) {
  if (!enabled || !cleanup.isReady || cleanup.queueTotal === 0) {
    return null;
  }

  return (
    <div className="mb-4 md:mb-6">
      <CleanupQueueCard
        isReady={cleanup.isReady}
        queueTotal={cleanup.queueTotal}
        queueProcessedCount={cleanup.queueProcessedCount}
        countsByState={cleanup.countsByState}
        currentCandidate={cleanup.currentCandidate}
        dateZones={dateZones}
        quota={cleanup.quota}
        isExpanded={cleanup.isExpanded}
        stoppedForToday={cleanup.stoppedForToday}
        bypassQuotaGate={cleanup.quotaGateDismissed}
        lastMarkedUsername={cleanup.lastMarkedUsername}
        notices={cleanup.notices}
        onExpand={() => cleanup.setIsExpanded(true)}
        onCollapse={() => cleanup.setIsExpanded(false)}
        onOpenProfile={username => cleanup.notifyProfileOpened(username, 'queue')}
        onAction={(username, action) => {
          void cleanup.applyAction(username, action, 'queue');
        }}
        onUndo={username => {
          void cleanup.undoMark(username);
        }}
        onUpgrade={() => openProSheet('quota', undefined, cleanup.quota.freeLimit)}
        onStopForToday={cleanup.stopForToday}
        onResumeToday={cleanup.resumeToday}
      />
    </div>
  );
}

export function ResultsCleanupListBar({
  enabled,
  cleanup,
}: {
  enabled: boolean;
  cleanup: UseCleanupQueueResult;
}) {
  if (!enabled) return null;

  return (
    <CleanupListBar
      countsByState={cleanup.countsByState}
      hideProcessed={cleanup.hideProcessed}
      onToggleHideProcessed={cleanup.setHideProcessed}
    />
  );
}

export function ResultsCleanupModals({
  enabled,
  cleanup,
}: {
  enabled: boolean;
  cleanup: UseCleanupQueueResult;
}) {
  if (!enabled) return null;

  return (
    <>
      <CleanupReturnSheet
        pendingReturn={cleanup.pendingReturn}
        quota={cleanup.quota}
        onAction={(username, action, source) => {
          void cleanup.applyAction(username, action, source);
        }}
        onDismiss={cleanup.dismissReturn}
      />
      <CleanupPaceDialog
        open={cleanup.pacePromptTarget !== null}
        recommendedPace={cleanup.quota.recommendedPace}
        onStopForToday={cleanup.stopForToday}
        onContinueAnyway={() => {
          void cleanup.confirmAbovePace();
        }}
        onCancel={cleanup.cancelAbovePace}
      />
    </>
  );
}
