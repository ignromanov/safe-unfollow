import { Eye, EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { CleanupCountsByState } from '@/hooks/useCleanupQueue';
import { cn } from '@/lib/utils';

export interface CleanupListBarProps {
  countsByState: CleanupCountsByState;
  hideProcessed: boolean;
  onToggleHideProcessed: (next: boolean) => void;
}

export function CleanupListBar({
  countsByState,
  hideProcessed,
  onToggleHideProcessed,
}: CleanupListBarProps) {
  const { t } = useTranslation('results');

  if (countsByState.total === 0) {
    return null;
  }

  const breakdown: string[] = [];
  if (countsByState.unfollowed > 0) {
    breakdown.push(t('cleanup.listBar.unfollowedCount', { count: countsByState.unfollowed }));
  }
  if (countsByState.kept > 0) {
    breakdown.push(t('cleanup.listBar.keptCount', { count: countsByState.kept }));
  }
  if (countsByState.gone > 0) {
    breakdown.push(t('cleanup.listBar.goneCount', { count: countsByState.gone }));
  }

  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card px-3.5 py-2.5">
      <button
        type="button"
        aria-pressed={hideProcessed}
        onClick={() => onToggleHideProcessed(!hideProcessed)}
        className={cn(
          'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-bold transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/80',
          hideProcessed
            ? 'border-primary/40 bg-primary/10 text-primary-strong hover:bg-primary/15'
            : 'border-border bg-muted/50 text-foreground hover:border-primary/40 hover:bg-accent'
        )}
      >
        {hideProcessed ? (
          <Eye className="size-4 shrink-0" aria-hidden="true" />
        ) : (
          <EyeOff className="size-4 shrink-0" aria-hidden="true" />
        )}
        <span className="tabular-nums">
          {t(hideProcessed ? 'cleanup.listBar.showMarked' : 'cleanup.listBar.hideMarked', {
            count: countsByState.total,
          })}
        </span>
      </button>

      {breakdown.length > 0 && (
        <p className="text-xs tabular-nums text-muted-foreground">{breakdown.join(' · ')}</p>
      )}
    </div>
  );
}
