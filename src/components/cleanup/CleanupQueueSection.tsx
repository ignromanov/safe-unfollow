import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PrefixedLink } from '@/components/PrefixedLink';
import { useReadyMadeName } from '@/components/results/use-list-entry';
import { ResultsCleanupModals } from '@/components/results/ResultsCleanupOverlay';
import { TruncatedFileCaveat } from '@/components/TruncatedFileCaveat';
import { buttonVariants } from '@/components/ui/button';
import { useCleanupQueue } from '@/hooks/useCleanupQueue';
import { useUploadCaveats } from '@/hooks/useUploadCaveats';
import { readCleanupList, rememberReturn } from '@/lib/cleanup/open-list';
import { queueListOf } from '@/lib/cleanup/queue-lists';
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
 * The list on /results only leads here (`ResultsActions`) and leaves the id of the ready-made list
 * to go through. Same hook, same marks, same return question as the list, so a mark made on either
 * page shows on the other.
 */
export function CleanupQueueSection({ fileHash }: { fileHash: string }) {
  const { t } = useTranslation('results');
  const caveats = useUploadCaveats(fileHash);
  const [list] = useState(readCleanupList);
  // On arrival and not on the link's press, so the browser's own Back opens the list again too.
  useEffect(() => rememberReturn(fileHash, list), [fileHash, list]);
  const listName = useReadyMadeName(list);
  const { intro } = queueListOf(list);
  const truncated = caveats.isRead ? caveats.truncatedRelationshipFile : 'not-applicable';
  const cleanup = useCleanupQueue({
    fileHash,
    enabled: caveats.isRead,
    truncatedRelationshipFile: truncated,
    dateZones: caveats.isRead ? caveats.dateZones : null,
    list,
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
          {listName ?? t('cleanup.queue.heading')}
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground md:text-base">
          {t(intro === null ? 'cleanup.page.intro' : `cleanup.page.introBy.${intro}`)}
        </p>
      </header>

      {/* The queue waits on `isRead` too, so this is in place before there is a button to push down.
          The ready-made lists a short file still offers name nobody wrongly, so they go without. */}
      {caveats.isRead && list === null && (
        <TruncatedFileCaveat truncated={truncated} context="cleanup" />
      )}

      {cleanup.marksUnavailable && <CleanupNotice>{t('cleanup.marksUnavailable')}</CleanupNotice>}

      {!cleanup.queueReady ? (
        <QueuePlaceholder />
      ) : cleanup.queueTotal === 0 ? (
        <CleanupCard>
          <p className="text-sm text-muted-foreground">
            {t(list === null ? 'cleanup.page.empty' : 'cleanup.page.emptyList')}
          </p>
        </CleanupCard>
      ) : (
        <CleanupQueueCard
          isReady={cleanup.queueReady}
          queueTotal={cleanup.queueTotal}
          queueProcessedCount={cleanup.queueProcessedCount}
          countsByState={cleanup.queueCountsByState}
          markedTotal={cleanup.countsByState.total}
          currentCandidate={cleanup.currentCandidate}
          list={list}
          truncated={truncated}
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
          onOpenProfile={({ username, relation, index }) =>
            cleanup.notifyProfileOpened(username, 'queue', relation, index)
          }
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
