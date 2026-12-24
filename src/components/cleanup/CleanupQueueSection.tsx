import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { PrefixedLink } from '@/components/PrefixedLink';
import { ResultsCleanupModals } from '@/components/results/ResultsCleanupOverlay';
import { TruncatedFileCaveat } from '@/components/TruncatedFileCaveat';
import { buttonVariants } from '@/components/ui/button';
import { useCleanupQueue } from '@/hooks/useCleanupQueue';
import { useUploadCaveats } from '@/hooks/useUploadCaveats';
import { openProSheet } from '@/lib/pro/pro-sheet-opener';
import { cn } from '@/lib/utils';

import { CleanupCard, CleanupNotice } from './cleanup-ui';
import { CleanupQueueCard, type LastMarked } from './CleanupQueueCard';

function QueuePlaceholder() {
  return (
    <div
      aria-busy="true"
      data-skeleton=""
      className="h-[30rem] rounded-4xl border border-border bg-card"
    />
  );
}

/**
 * The cleanup queue's own page (`/cleanup`): one account at a time, the whole screen for it.
 * The list on /results only leads here ("Start cleanup", `ResultsActions`). Same hook, same marks, same return
 * question as the list, so a mark made on either page shows on the other.
 */
export function CleanupQueueSection({ fileHash }: { fileHash: string }) {
  const { t } = useTranslation('results');
  const caveats = useUploadCaveats(fileHash);
  const cleanup = useCleanupQueue({
    fileHash,
    enabled: caveats.isRead,
    truncatedRelationshipFile: caveats.isRead
      ? caveats.truncatedRelationshipFile
      : 'not-applicable',
    dateZones: caveats.isRead ? caveats.dateZones : null,
  });

  const record = cleanup.lastMarkedUsername
    ? cleanup.marks.get(cleanup.lastMarkedUsername)
    : undefined;
  const lastMarked: LastMarked | null =
    cleanup.lastMarkedUsername && record
      ? { username: cleanup.lastMarkedUsername, state: record.state }
      : null;

  return (
    <div className="mx-auto w-full max-w-xl space-y-6 py-6 md:py-10">
      <PrefixedLink
        to="/results"
        className={cn(
          buttonVariants({ variant: 'ghost', size: 'sm' }),
          '-ms-3 text-muted-foreground no-underline'
        )}
      >
        <ArrowLeft className="rtl:-scale-x-100" aria-hidden="true" />
        {t('cleanup.page.back')}
      </PrefixedLink>

      <header className="space-y-2">
        <h1 className="font-display text-3xl leading-tight font-extrabold tracking-[-0.04em] text-foreground rtl:tracking-normal md:text-4xl">
          {t('cleanup.queue.heading')}
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground md:text-base">
          {t('cleanup.page.intro')}
        </p>
      </header>

      {/* The queue waits on `isRead` too, so this is in place before there is a button to push down. */}
      {caveats.isRead && (
        <TruncatedFileCaveat truncated={caveats.truncatedRelationshipFile} context="cleanup" />
      )}

      {cleanup.marksUnavailable && <CleanupNotice>{t('cleanup.marksUnavailable')}</CleanupNotice>}

      {!cleanup.isReady ? (
        <QueuePlaceholder />
      ) : cleanup.queueTotal === 0 ? (
        <CleanupCard>
          <p className="text-sm text-muted-foreground">{t('cleanup.page.empty')}</p>
        </CleanupCard>
      ) : (
        <CleanupQueueCard
          isReady={cleanup.isReady}
          queueTotal={cleanup.queueTotal}
          queueProcessedCount={cleanup.queueProcessedCount}
          countsByState={cleanup.countsByState}
          currentCandidate={cleanup.currentCandidate}
          dateZones={caveats.isRead ? caveats.dateZones : null}
          quota={cleanup.quota}
          isExpanded={true}
          hideHeading
          stoppedForToday={cleanup.stoppedForToday}
          saveFailed={cleanup.saveFailed}
          paceConfirmedToday={cleanup.paceConfirmedToday}
          lastMarked={lastMarked}
          notices={cleanup.notices}
          onExpand={() => {}}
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
      )}

      <ResultsCleanupModals enabled={caveats.isRead} cleanup={cleanup} />
    </div>
  );
}
