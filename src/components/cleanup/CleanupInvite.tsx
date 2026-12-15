import { ArrowRight, BellOff, BellRing, CheckCircle2 } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { PrefixedLink } from '@/components/PrefixedLink';
import { buttonVariants } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { AskPause } from '@/hooks/useCleanupQueue';
import type { DailyQuotaSnapshot } from '@/lib/cleanup/quota';
import { cleanupTelemetry, type CleanupInviteSurface } from '@/lib/stats/cleanup-events';
import { cn } from '@/lib/utils';

import { CLEANUP_PATH } from './cleanup-copy';
import { CardHead, CleanupCard } from './cleanup-ui';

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
  surface,
  className,
}: {
  className?: string;
  /** Which of the two placements this card is, for `cleanup_open`. */
  surface: CleanupInviteSurface;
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
      <CardHead id={headingId} title={t('cleanup.queue.heading')} body={t('cleanup.invite.lead')} />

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
        // Safe on `onClick`: this card never ships in prerendered HTML, so no press predates React.
        onClick={() => cleanupTelemetry.queueOpen(surface)}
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
      <Switch checked={on} onCheckedChange={onChange} aria-labelledby={labelId} />
    </div>
  );
}
