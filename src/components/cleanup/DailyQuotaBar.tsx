import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { DailyQuotaSnapshot } from '@/lib/cleanup/quota';

import { cn } from '@/lib/utils';

import { CleanupNotice } from './cleanup-ui';

export interface DailyQuotaBarProps {
  quota: DailyQuotaSnapshot;
  /**
   * `full` explains the numbers once (entry card, gate cards): the pace disclaimer and the
   * young-account notice. `inline` is the working view inside the active queue: numbers and bar.
   */
  variant?: 'full' | 'inline';
}

function barSegments(quota: DailyQuotaSnapshot) {
  const pace = Math.max(1, quota.recommendedPace);
  const used = Math.min(100, (quota.usedToday / pace) * 100);
  if (quota.isPro) return { used, free: 0, locked: 0 };
  const free = Math.max(0, Math.min(100 - used, (quota.freeRemaining / pace) * 100));
  return { used, free, locked: Math.max(0, 100 - used - free) };
}

/**
 * Today's unfollows against the recommended pace, always as both numbers ("4 of 40 today").
 * The hatched segment is the part Pro opens; the text beside it says so, so the bar never
 * carries meaning by colour alone.
 */
export function DailyQuotaBar({ quota, variant = 'full' }: DailyQuotaBarProps) {
  const { t } = useTranslation('results');
  const segments = barSegments(quota);
  const overPace = quota.isPro && quota.usedToday > quota.recommendedPace;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm">
        <span className="font-semibold tabular-nums text-foreground">
          {quota.isPro
            ? t('cleanup.quota.usedToday', { used: quota.usedToday })
            : t('cleanup.quota.usedOfPace', { used: quota.usedToday, pace: quota.recommendedPace })}
        </span>
        <span className="text-xs tabular-nums text-muted-foreground">
          {quota.isPro
            ? t('cleanup.quota.paceHint', { pace: quota.recommendedPace })
            : t('cleanup.quota.freeLeft', { remaining: quota.freeRemaining })}
        </span>
      </div>

      <div className="flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <span
          className={cn('block h-full', overPace ? 'bg-amber-500' : 'bg-primary')}
          data-over-pace={overPace ? '' : undefined}
          style={{ width: `${segments.used}%` }}
        />
        {segments.free > 0 && (
          <span className="block h-full" style={{ width: `${segments.free}%` }} />
        )}
        {segments.locked > 0 && (
          <span
            className="block h-full bg-[repeating-linear-gradient(135deg,var(--pro-fg)_0_2px,transparent_2px_6px)] opacity-40"
            style={{ width: `${segments.locked}%` }}
          />
        )}
      </div>

      {!quota.isPro && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Sparkles className="size-3.5 shrink-0 text-pro-fg" aria-hidden="true" />
          <span>{t('cleanup.quota.unlockWithPro', { extra: quota.proExtraCount })}</span>
        </p>
      )}

      {variant === 'full' && (
        <>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t('cleanup.quota.paceDisclaimer', { pace: quota.recommendedPace })}
          </p>
          {quota.isYoungAccount && (
            <CleanupNotice>
              {t('cleanup.quota.youngAccountNotice', {
                pace: quota.recommendedPace,
                freeLimit: quota.freeLimit,
              })}
            </CleanupNotice>
          )}
        </>
      )}
    </div>
  );
}
