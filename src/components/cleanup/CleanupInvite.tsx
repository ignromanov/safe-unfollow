import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { PrefixedLink } from '@/components/PrefixedLink';
import { buttonVariants } from '@/components/ui/button';
import type { DailyQuotaSnapshot } from '@/lib/cleanup/quota';
import { cn } from '@/lib/utils';

import { CLEANUP_PATH } from './cleanup-copy';
import { CleanupCard } from './cleanup-ui';

/**
 * The invitation under the account list. The queue itself is its own page (`/cleanup`): working
 * through accounts one by one is a different task from reading the list, and it needs the whole
 * screen. This card says what the queue is, where the reader stopped and what today allows.
 */
export function CleanupInvite({
  queueTotal,
  queueProcessedCount,
  allReviewed,
  quota,
}: {
  queueTotal: number;
  queueProcessedCount: number;
  allReviewed: boolean;
  quota: DailyQuotaSnapshot;
}) {
  const { t } = useTranslation('results');
  const headingId = useId();
  if (queueTotal === 0) return null;

  const status = quota.isPro
    ? t('cleanup.quota.proNoCap')
    : t('cleanup.quota.freeLeft', { remaining: quota.freeRemaining });

  return (
    <CleanupCard labelledBy={headingId} className="mt-4 md:mt-6">
      <div className="space-y-1.5">
        <h2 id={headingId} className="font-display text-lg leading-snug font-bold text-foreground">
          {t('cleanup.queue.heading')}
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{t('cleanup.invite.lead')}</p>
      </div>

      {allReviewed ? (
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />
          {t('cleanup.allDone.title', { total: queueTotal })}
        </p>
      ) : (
        <p className="flex flex-wrap gap-x-2 text-sm tabular-nums text-muted-foreground">
          <span className="font-semibold text-foreground">
            {t('cleanup.invite.progress', { processed: queueProcessedCount, total: queueTotal })}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {t('cleanup.quota.usedOfPace', {
              used: quota.usedToday,
              pace: quota.recommendedPace,
            })}
          </span>
          <span aria-hidden="true">·</span>
          <span>{status}</span>
        </p>
      )}

      <PrefixedLink
        to={CLEANUP_PATH}
        className={cn(
          buttonVariants({ size: 'lg', variant: allReviewed ? 'outline' : 'default' }),
          'w-full no-underline'
        )}
      >
        {t(queueProcessedCount > 0 ? 'cleanup.invite.continue' : 'cleanup.invite.open')}
        <ArrowRight className="rtl:-scale-x-100" aria-hidden="true" />
      </PrefixedLink>
    </CleanupCard>
  );
}
