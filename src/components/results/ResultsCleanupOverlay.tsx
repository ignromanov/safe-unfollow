import { useEffect, useRef } from 'react';

import { CleanupQueueCard, type LastMarked } from '@/components/cleanup/CleanupQueueCard';
import { CleanupReturnSheet } from '@/components/cleanup/CleanupReturnSheet';
import { MarkFilterChips, MarkedCountLine } from '@/components/cleanup/MarkedControls';
import type { DateZones } from '@/core/types';
import type { UseCleanupQueueResult } from '@/hooks/useCleanupQueue';
import { useMinWidth } from '@/hooks/useMinWidth';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { openProSheet } from '@/lib/pro/pro-sheet-opener';

/** Tailwind's `lg`: where /results turns into a sidebar and a list. */
const DESKTOP_MIN_WIDTH = 1024;

function lastMarkedOf(cleanup: UseCleanupQueueResult): LastMarked | null {
  const username = cleanup.lastMarkedUsername;
  if (!username) return null;
  const record = cleanup.marks.get(username);
  return record ? { username, state: record.state } : null;
}

function openQuotaPro(cleanup: UseCleanupQueueResult): void {
  openProSheet('quota', undefined, cleanup.quota.freeLimit);
}

/**
 * The queue card renders in one of two slots: under the filters in the desktop sidebar, or after
 * the list in the single mobile column. The list comes first on a phone; on a desktop the queue
 * sits beside it. Client-only (it waits for IndexedDB), so choosing the slot after mount is safe.
 */
export function ResultsCleanupCard({
  enabled,
  cleanup,
  dateZones,
  slot,
}: {
  enabled: boolean;
  cleanup: UseCleanupQueueResult;
  dateZones: DateZones | null;
  slot: 'sidebar' | 'afterList';
}) {
  const isDesktop = useMinWidth(DESKTOP_MIN_WIDTH);
  const reducedMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const scrollOnExpandRef = useRef(false);

  useEffect(() => {
    if (!cleanup.isExpanded || !scrollOnExpandRef.current) return;
    scrollOnExpandRef.current = false;
    ref.current?.scrollIntoView?.({
      block: 'start',
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  }, [cleanup.isExpanded, reducedMotion]);

  const inThisSlot = (slot === 'sidebar') === isDesktop;
  if (!enabled || !inThisSlot || !cleanup.isReady || cleanup.queueTotal === 0) {
    return null;
  }

  return (
    <div ref={ref} className={slot === 'afterList' ? 'mt-4 scroll-mt-24 md:mt-6' : 'scroll-mt-24'}>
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
        onExpand={() => {
          scrollOnExpandRef.current = true;
          cleanup.setIsExpanded(true);
        }}
        onCollapse={() => cleanup.setIsExpanded(false)}
        onOpenProfile={username => cleanup.notifyProfileOpened(username, 'queue')}
        onAction={(username, action) => {
          void cleanup.applyAction(username, action, 'queue');
        }}
        onUndo={username => {
          void cleanup.undoMark(username);
        }}
        onUpgrade={() => openQuotaPro(cleanup)}
        onStopForToday={cleanup.stopForToday}
        onResumeToday={cleanup.resumeToday}
        onConfirmAbovePace={cleanup.confirmAbovePace}
      />
    </div>
  );
}

export function ResultsMarkedCountLine({
  enabled,
  cleanup,
}: {
  enabled: boolean;
  cleanup: UseCleanupQueueResult;
}) {
  if (!enabled) return null;
  return (
    <MarkedCountLine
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
        cleanup.dismissReturn();
        openQuotaPro(cleanup);
      }}
      onPause={cleanup.pauseAsk}
    />
  );
}
