import { Eye } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { CleanupCountsByState } from '@/hooks/useCleanupQueue';
import { cn } from '@/lib/utils';

import { markBreakdown } from './cleanup-copy';

export interface CleanupListBarProps {
  countsByState: CleanupCountsByState;
  hideProcessed: boolean;
  onToggleHideProcessed: (next: boolean) => void;
}

/**
 * One toggle with one name. "Show marked" is pressed when marked rows are in the list; the label
 * never flips, because a label that changes together with `aria-pressed` announces the opposite
 * of what is on screen ("Hide marked, pressed" while they are shown).
 */
export function CleanupListBar({
  countsByState,
  hideProcessed,
  onToggleHideProcessed,
}: CleanupListBarProps) {
  const { t } = useTranslation('results');

  if (countsByState.total === 0) return null;

  const showing = !hideProcessed;
  const breakdown = markBreakdown(t, countsByState);

  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <button
        type="button"
        aria-pressed={showing}
        onClick={() => onToggleHideProcessed(showing)}
        className={cn(
          'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-bold transition-colors outline-none touch-manipulation focus-visible:ring-[3px] focus-visible:ring-ring/80 sm:min-h-10',
          showing
            ? 'border-primary/40 bg-primary/10 text-primary-strong hover:bg-primary/15'
            : 'border-border bg-card text-foreground hover:border-primary/40 hover:bg-accent'
        )}
      >
        <Eye className="size-4 shrink-0" aria-hidden="true" />
        <span className="tabular-nums">
          {t('cleanup.listBar.showMarked', { count: countsByState.total })}
        </span>
      </button>

      {breakdown && <p className="text-xs tabular-nums text-muted-foreground">{breakdown}</p>}
    </div>
  );
}
