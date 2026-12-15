import { ArrowRight, BellOff, BellRing, CheckCircle2 } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { PrefixedLink } from '@/components/PrefixedLink';
import { buttonVariants } from '@/components/ui/button';
import type { AskPause } from '@/hooks/useCleanupQueue';
import type { DailyQuotaSnapshot } from '@/lib/cleanup/quota';
import { cn } from '@/lib/utils';

import { CLEANUP_PATH } from './cleanup-copy';
import { CleanupCard } from './cleanup-ui';

/**
 * The invitation to the queue: under the filters on desktop, under the list on phones. The queue itself is its own page (`/cleanup`): working
 * through accounts one by one is a different task from reading the list, and it needs the whole
 * screen. This card says what the queue is, where the reader stopped and what today allows.
 */
export function CleanupInvite({
  queueTotal,
  queueProcessedCount,
  allReviewed,
  quota,
  askPaused = 'none',
  onPauseAsk,
  onResumeAsk,
  className,
}: {
  className?: string;
  /** The "What did you do" question after list profiles: a switch here, off until tomorrow. */
  askPaused?: AskPause;
  onPauseAsk?: () => void;
  onResumeAsk?: () => void;
  queueTotal: number;
  queueProcessedCount: number;
  allReviewed: boolean;
  quota: DailyQuotaSnapshot;
}) {
  const { t } = useTranslation('results');
  const headingId = useId();
  if (queueTotal === 0) return null;

  const status = quota.isPro
    ? t('cleanup.quota.paceHint', { pace: quota.recommendedPace })
    : t('cleanup.quota.freeLeft', { remaining: quota.freeRemaining });

  return (
    <CleanupCard labelledBy={headingId} className={className}>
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
        // Two lines, never a wrapped run of dots: in the 20rem sidebar a "·" left at a line's
        // end reads as a typo. Progress first, today's allowance under it.
        <p className="flex flex-col gap-0.5 text-sm tabular-nums text-muted-foreground">
          <span className="font-semibold text-foreground">
            {t('cleanup.invite.progress', { processed: queueProcessedCount, total: queueTotal })}
          </span>
          <span>
            <span>
              {quota.isPro
                ? t('cleanup.quota.usedToday', { used: quota.usedToday })
                : t('cleanup.quota.usedOfPace', {
                    used: quota.usedToday,
                    pace: quota.recommendedPace,
                  })}
            </span>
            <span aria-hidden="true"> · </span>
            <span>{status}</span>
          </span>
        </p>
      )}

      {onPauseAsk && onResumeAsk && (
        <AskSwitch
          on={askPaused === 'none'}
          onChange={next => (next ? onResumeAsk() : onPauseAsk())}
        />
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

/**
 * The return question after list profiles, as a setting the reader can see in both states. Off
 * lasts until local midnight, the same pause the sheet's "Don't ask again today" sets.
 */
function AskSwitch({ on, onChange }: { on: boolean; onChange: (next: boolean) => void }) {
  const { t } = useTranslation('results');
  const labelId = useId();
  const Icon = on ? BellRing : BellOff;
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-muted px-3 py-2.5">
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-xs leading-snug">
        <p id={labelId} className="font-medium text-foreground">
          {t('cleanup.invite.askLabel')}
        </p>
        {!on && <p className="text-muted-foreground">{t('cleanup.invite.askOffUntil')}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={labelId}
        onClick={() => onChange(!on)}
        className={cn(
          "relative inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full border border-transparent p-0.5 transition-colors outline-none after:absolute after:-inset-2.5 after:content-[''] focus-visible:ring-[3px] focus-visible:ring-ring/80 touch-manipulation",
          on ? 'bg-primary' : 'bg-muted-foreground/60'
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'block size-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none',
            on ? 'translate-x-4 rtl:-translate-x-4' : 'translate-x-0'
          )}
        />
      </button>
    </div>
  );
}
