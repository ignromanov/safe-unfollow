import { Info, Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { DailyQuotaSnapshot } from '@/lib/cleanup/quota';

export interface DailyQuotaBarProps {
  quota: DailyQuotaSnapshot;
}

export function DailyQuotaBar({ quota }: DailyQuotaBarProps) {
  const { t } = useTranslation('results');

  const safePace = Math.max(1, quota.recommendedPace);
  const filledPercent = Math.min(100, (quota.usedToday / safePace) * 100);
  const freeLeftPercent = quota.isPro
    ? 0
    : Math.max(0, Math.min(100 - filledPercent, (quota.freeRemaining / safePace) * 100));
  const lockedPercent = quota.isPro ? 0 : Math.max(0, 100 - filledPercent - freeLeftPercent);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-bold tabular-nums text-foreground">
          {t('cleanup.quota.usedOfPace', {
            used: quota.usedToday,
            pace: quota.recommendedPace,
          })}
        </span>
        <span className="text-muted-foreground tabular-nums">
          {quota.isPro
            ? t('cleanup.quota.recommendedPace')
            : t('cleanup.quota.freeLeft', { remaining: quota.freeRemaining })}
        </span>
      </div>

      <div className="flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <span className="block h-full bg-primary" style={{ width: `${filledPercent}%` }} />
        {!quota.isPro && freeLeftPercent > 0 && (
          <span className="block h-full" style={{ width: `${freeLeftPercent}%` }} />
        )}
        {!quota.isPro && lockedPercent > 0 && (
          <span
            className="block h-full bg-[repeating-linear-gradient(135deg,var(--muted-foreground)_0_2px,transparent_2px_6px)] opacity-35"
            style={{ width: `${lockedPercent}%` }}
          />
        )}
      </div>

      {!quota.isPro && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Lock className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>{t('cleanup.quota.unlockWithPro', { extra: quota.proExtraCount })}</span>
        </p>
      )}

      <p className="text-xs leading-relaxed text-muted-foreground">
        {t('cleanup.quota.paceDisclaimer', { pace: quota.recommendedPace })}
      </p>

      {quota.isYoungAccount && (
        <div className="flex items-start gap-2 rounded-xl border border-border bg-muted p-3 text-xs leading-relaxed text-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>
            {t('cleanup.quota.youngAccountNotice', {
              pace: quota.recommendedPace,
              freeLimit: quota.freeLimit,
            })}
          </span>
        </div>
      )}
    </div>
  );
}
