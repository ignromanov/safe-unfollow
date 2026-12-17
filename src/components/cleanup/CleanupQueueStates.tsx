import { CheckCircle2, Sparkles } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { OfficialVersionLink } from '@/components/pro/OfficialVersionLink';
import { WrapButton } from '@/components/ui/wrap-button';
import type { CleanupCountsByState } from '@/hooks/useCleanupQueue';
import type { DailyQuotaSnapshot } from '@/lib/cleanup/quota';
import { isKeyless } from '@/lib/pro/edition';

import { markBreakdown } from './cleanup-copy';
import { CardHead, CardHeading, CleanupCard } from './cleanup-ui';
import { DailyQuotaBar } from './DailyQuotaBar';

/**
 * The resting states of the cleanup queue card. Each gate sits BEFORE the next profile is
 * opened, never after: what a reader already did in Instagram is always recorded.
 */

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
      <WrapButton type="button" size="lg" onClick={onExpand} className="w-full">
        {t('cleanup.queue.startButton')}
      </WrapButton>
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
      <CardHead
        id={headingId}
        title={t('cleanup.quotaReached.title', { used: quota.freeLimit, limit: quota.freeLimit })}
        body={
          isKeyless()
            ? t('selfBuild.limitedBody', { ns: 'common' })
            : t('cleanup.quotaReached.body')
        }
      />
      <DailyQuotaBar quota={quota} />
      <div className="flex flex-col gap-2">
        {isKeyless() ? (
          <OfficialVersionLink className="w-full" />
        ) : (
          <WrapButton type="button" size="lg" onClick={onUpgrade} className="w-full">
            <Sparkles aria-hidden="true" />
            {t('cleanup.quotaReached.continueToday')}
          </WrapButton>
        )}
        <WrapButton
          type="button"
          variant="ghost"
          size="lg"
          onClick={onStopForToday}
          className="w-full text-muted-foreground"
        >
          {t('cleanup.quotaReached.comeBackTomorrow')}
        </WrapButton>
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
      <CardHead
        id={headingId}
        title={t('cleanup.paceDialog.title')}
        body={t('cleanup.paceDialog.description', { pace: quota.recommendedPace })}
      />
      <DailyQuotaBar quota={quota} variant="inline" />
      <div className="flex flex-col gap-2">
        <WrapButton type="button" size="lg" onClick={onStopForToday} className="w-full">
          {t('cleanup.paceDialog.stopForToday')}
        </WrapButton>
        <WrapButton
          type="button"
          variant="outline"
          size="lg"
          onClick={onContinueAnyway}
          className="w-full"
        >
          {t('cleanup.paceDialog.continueAnyway')}
        </WrapButton>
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
      <CardHead
        id={headingId}
        title={t('cleanup.doneForToday.title')}
        body={t('cleanup.doneForToday.body', { processed: queueProcessedCount })}
        bodyClassName="text-sm tabular-nums text-muted-foreground"
      />
      <WrapButton type="button" variant="outline" onClick={onResumeToday}>
        {t('cleanup.doneForToday.openQueue')}
      </WrapButton>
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
