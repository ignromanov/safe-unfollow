import { CheckCircle2, Sparkles } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import type { CleanupCountsByState } from '@/hooks/useCleanupQueue';
import type { DailyQuotaSnapshot } from '@/lib/cleanup/quota';

import { markBreakdown } from './cleanup-copy';
import { CleanupCard } from './cleanup-ui';
import { DailyQuotaBar } from './DailyQuotaBar';

/**
 * The resting states of the cleanup queue card. Each gate sits BEFORE the next profile is
 * opened, never after: what a reader already did in Instagram is always recorded.
 */

function CardHeading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="font-display text-lg leading-snug font-bold text-foreground">
      {children}
    </h2>
  );
}

export function CompactQueueCard({
  queueTotal,
  queueProcessedCount,
  quota,
  onExpand,
}: {
  queueTotal: number;
  queueProcessedCount: number;
  quota: DailyQuotaSnapshot;
  onExpand: () => void;
}) {
  const { t } = useTranslation('results');
  const headingId = useId();
  return (
    <CleanupCard labelledBy={headingId}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <CardHeading id={headingId}>{t('cleanup.queue.heading')}</CardHeading>
        <p className="text-sm tabular-nums text-muted-foreground">
          {t('cleanup.queue.position', { position: queueProcessedCount, total: queueTotal })}
        </p>
      </div>
      <DailyQuotaBar quota={quota} />
      <Button type="button" size="lg" onClick={onExpand} className="w-full">
        {t('cleanup.queue.startButton')}
      </Button>
    </CleanupCard>
  );
}

export function FreeQuotaReachedCard({
  quota,
  onUpgrade,
  onStopForToday,
}: {
  quota: DailyQuotaSnapshot;
  onUpgrade: () => void;
  onStopForToday: () => void;
}) {
  const { t } = useTranslation('results');
  const headingId = useId();
  return (
    <CleanupCard labelledBy={headingId}>
      <div className="space-y-1.5">
        <CardHeading id={headingId}>
          {t('cleanup.quotaReached.title', { used: quota.freeLimit, limit: quota.freeLimit })}
        </CardHeading>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t('cleanup.quotaReached.body')}
        </p>
      </div>
      <DailyQuotaBar quota={quota} />
      <div className="flex flex-col gap-2">
        <Button type="button" size="lg" onClick={onUpgrade} className="w-full">
          <Sparkles aria-hidden="true" />
          {t('cleanup.quotaReached.continueToday')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="lg"
          onClick={onStopForToday}
          className="w-full text-muted-foreground"
        >
          {t('cleanup.quotaReached.comeBackTomorrow')}
        </Button>
      </div>
    </CleanupCard>
  );
}

/** Pro only: shown once a day when today's unfollows reach the recommended pace. */
export function PaceGateCard({
  quota,
  onStopForToday,
  onContinueAnyway,
}: {
  quota: DailyQuotaSnapshot;
  onStopForToday: () => void;
  onContinueAnyway: () => void;
}) {
  const { t } = useTranslation('results');
  const headingId = useId();
  return (
    <CleanupCard labelledBy={headingId}>
      <div className="space-y-1.5">
        <CardHeading id={headingId}>{t('cleanup.paceDialog.title')}</CardHeading>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t('cleanup.paceDialog.description', { pace: quota.recommendedPace })}
        </p>
      </div>
      <DailyQuotaBar quota={quota} variant="inline" />
      <div className="flex flex-col gap-2">
        <Button type="button" size="lg" onClick={onStopForToday} className="w-full">
          {t('cleanup.paceDialog.stopForToday')}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={onContinueAnyway}
          className="w-full"
        >
          {t('cleanup.paceDialog.continueAnyway')}
        </Button>
      </div>
    </CleanupCard>
  );
}

export function StoppedForTodayCard({
  queueProcessedCount,
  onResumeToday,
}: {
  queueProcessedCount: number;
  onResumeToday: () => void;
}) {
  const { t } = useTranslation('results');
  const headingId = useId();
  return (
    <CleanupCard labelledBy={headingId}>
      <div className="space-y-1.5">
        <CardHeading id={headingId}>{t('cleanup.doneForToday.title')}</CardHeading>
        <p className="text-sm tabular-nums text-muted-foreground">
          {t('cleanup.doneForToday.body', { processed: queueProcessedCount })}
        </p>
      </div>
      <Button type="button" variant="outline" onClick={onResumeToday}>
        {t('cleanup.doneForToday.openQueue')}
      </Button>
    </CleanupCard>
  );
}

export function AllCompleteCard({
  queueTotal,
  countsByState,
}: {
  queueTotal: number;
  countsByState: CleanupCountsByState;
}) {
  const { t } = useTranslation('results');
  const headingId = useId();
  const breakdown = markBreakdown(t, countsByState);
  return (
    <CleanupCard labelledBy={headingId}>
      <div className="flex items-start gap-2">
        <CheckCircle2 className="mt-1 size-5 shrink-0 text-success" aria-hidden="true" />
        <div className="space-y-1">
          <CardHeading id={headingId}>
            {t('cleanup.allDone.title', { total: queueTotal })}
          </CardHeading>
          {breakdown && <p className="text-sm tabular-nums text-muted-foreground">{breakdown}</p>}
        </div>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">{t('cleanup.disclosure')}</p>
    </CleanupCard>
  );
}
