import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { isKeyless } from '@/lib/pro/edition';

export interface ExportScopeBarProps {
  /** Rows the file holds: the free sample, or every row once unlocked. */
  rows: number;
  /** Rows in the view the file was cut from. */
  total: number;
  isPro: boolean;
}

/** Below this the free part of a long list would be a hairline, or nothing at all. */
const FREE_PART_MIN_PX = 5;

/**
 * How much of the list a file holds, before the press and on the free receipt
 * (design-system/components/ExportScopeBar). Same anatomy as the cleanup
 * `DailyQuotaBar`: both numbers in words, an 8px track, the part Pro opens hatched in
 * `pro-fg`, and a sparkle line. The bar is `aria-hidden`; the words carry the state,
 * so nothing depends on colour or on the hatch.
 *
 * Not rendered for a view short enough to hand over whole (`mode="small"`): there is
 * no rest to show.
 */
export function ExportScopeBar({ rows, total, isPro }: ExportScopeBarProps) {
  const { t, i18n } = useTranslation('results');
  const format = (value: number): string => value.toLocaleString(i18n.language);
  const rest = Math.max(0, total - rows);
  const showRest = !isPro && rest > 0;
  const freeShare = total > 0 ? Math.min(100, (rows / total) * 100) : 100;

  return (
    <div className="flex flex-col gap-2">
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className="text-sm font-semibold tabular-nums text-foreground">
          {t('export.scope.inFile', { rows: format(rows), total: format(total) })}
        </span>
        <span className="text-xs text-muted-foreground">
          {/* An own build hands over the whole file without Pro, so it names no tier. */}
          {isPro ? !isKeyless() && t('export.scope.pro') : t('export.scope.free')}
        </span>
      </p>

      <div className="flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <span
          className="block h-full shrink-0 bg-primary"
          style={{ width: `${freeShare}%`, minWidth: FREE_PART_MIN_PX }}
        />
        {showRest && (
          <span className="block h-full flex-1 bg-[repeating-linear-gradient(135deg,var(--pro-fg)_0_2px,transparent_2px_6px)] opacity-40" />
        )}
      </div>

      {showRest && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Sparkles className="size-3.5 shrink-0 text-pro-fg" aria-hidden="true" />
          <span>{t('export.scope.more', { rest: format(rest) })}</span>
        </p>
      )}
    </div>
  );
}
