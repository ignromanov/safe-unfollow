import { CleanupListBar } from '@/components/cleanup/CleanupListBar';
import { CleanupQueueCard, type LastMarked } from '@/components/cleanup/CleanupQueueCard';
import { CleanupReturnSheet } from '@/components/cleanup/CleanupReturnSheet';
import type { DateZones } from '@/core/types';
import type { UseCleanupQueueResult } from '@/hooks/useCleanupQueue';
import { openProSheet } from '@/lib/pro/pro-sheet-opener';

function lastMarkedOf(cleanup: UseCleanupQueueResult): LastMarked | null {
  const username = cleanup.lastMarkedUsername;
  if (!username) return null;
  const record = cleanup.marks.get(username);
  return record ? { username, state: record.state } : null;
}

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
        paceConfirmedToday={cleanup.paceConfirmedToday}
        lastMarked={lastMarkedOf(cleanup)}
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
        onConfirmAbovePace={cleanup.confirmAbovePace}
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
    <CleanupReturnSheet
      pendingReturn={cleanup.pendingReturn}
      quota={cleanup.quota}
      onAction={(username, action, source) => {
        void cleanup.applyAction(username, action, source);
      }}
      onDismiss={cleanup.dismissReturn}
    />
  );
}
