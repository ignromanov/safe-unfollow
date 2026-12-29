import {
  ArrowRight,
  ArrowUpDown,
  Ban,
  Download,
  LayoutList,
  ListChecks,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { ProSheetSource } from '@/lib/export/pro-plans';
import { cn } from '@/lib/utils';

type Included = 'export' | 'cleanup' | 'lists' | 'sort' | 'adFree';

const ICON: Record<Included, LucideIcon> = {
  export: Download,
  cleanup: ListChecks,
  lists: LayoutList,
  sort: ArrowUpDown,
  adFree: Ban,
};

/** The reason you came goes first (design system: ProPaywallSheet). */
function orderFor(source: ProSheetSource): readonly Included[] {
  if (source === 'ads') return ['adFree', 'cleanup', 'export', 'lists', 'sort'];
  if (source === 'quota') return ['cleanup', 'export', 'lists', 'sort', 'adFree'];
  if (source === 'sort') return ['sort', 'lists', 'export', 'cleanup', 'adFree'];
  if (source === 'lists') return ['lists', 'sort', 'export', 'cleanup', 'adFree'];
  return ['export', 'cleanup', 'lists', 'sort', 'adFree'];
}

export interface ProBenefitRowsProps {
  source: ProSheetSource;
  /** Rows in the view the free sample was cut from: the export's "with Pro" value. */
  rowCount?: number;
  /** Free daily unfollow limit for this account (5 young, 10 standard). */
  dailyLimit?: number;
}

/**
 * "What Pro gives you · now → with Pro" (design system: ProPaywallSheet): 36px icon
 * tile, title 14px 600, detail 12px, values right-aligned, `muted-foreground` now and
 * `pro-fg` bold with Pro. The lead row sits on `pro-bg` with a gradient-filled tile;
 * the others get a `muted` tile with a `pro-fg` icon. Values come from the reader's
 * own view, in the browser; nothing here reaches checkout or analytics.
 */
export function ProBenefitRows({ source, rowCount, dailyLimit = 10 }: ProBenefitRowsProps) {
  const { t, i18n } = useTranslation('common');
  const values: Record<Included, readonly [string, string]> = {
    export: [
      t('pro.sheet.value.exportNow'),
      rowCount
        ? new Intl.NumberFormat(i18n.language).format(rowCount)
        : t('pro.sheet.value.exportPro'),
    ],
    cleanup: [
      t('pro.sheet.value.cleanupNow', { limit: dailyLimit }),
      t('pro.sheet.value.cleanupPro'),
    ],
    lists: [t('pro.sheet.value.listsNow'), t('pro.sheet.value.listsPro')],
    sort: [t('pro.sheet.value.sortNow'), t('pro.sheet.value.sortPro')],
    adFree: [t('pro.sheet.value.adsNow'), t('pro.sheet.value.adsPro')],
  };

  return (
    <section aria-labelledby="pro-gives-heading" className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2">
        <h3
          id="pro-gives-heading"
          className="font-sans text-xs leading-4 font-bold tracking-wider text-muted-foreground uppercase"
        >
          {t('pro.sheet.givesHeading')}
        </h3>
        <span className="text-xs leading-4 text-muted-foreground">{t('pro.sheet.nowWithPro')}</span>
      </div>
      <ul className="flex flex-col gap-1">
        {orderFor(source).map((item, index) => {
          const Icon = ICON[item];
          const lead = index === 0;
          const [now, withPro] = values[item];
          return (
            <li
              key={item}
              className={cn(
                '-mx-2.5 flex items-center gap-3 rounded-2xl px-2.5 py-2',
                lead && 'bg-pro-bg'
              )}
            >
              <span
                className={cn(
                  'grid size-9 shrink-0 place-items-center rounded-xl',
                  lead ? 'bg-gradient-brand text-white' : 'bg-muted text-pro-fg'
                )}
              >
                <Icon className="size-4.5" aria-hidden="true" />
              </span>
              <span className="flex min-w-0 grow flex-col">
                <span className="text-sm leading-5 font-semibold">
                  {t(`pro.sheet.included.${item}`)}
                </span>
                <span className="text-xs leading-snug text-muted-foreground">
                  {t(`pro.sheet.includedDetail.${item}`)}
                </span>
              </span>
              <span className="flex shrink-0 items-baseline gap-1.5 text-xs whitespace-nowrap tabular-nums">
                <span className="text-muted-foreground">{now}</span>
                {/* An icon, not U+2192: the shipped Inter subset has no arrow glyph. */}
                <ArrowRight
                  className="size-3 self-center text-muted-foreground rtl:-scale-x-100"
                  aria-hidden="true"
                />
                <b className="text-sm text-pro-fg">{withPro}</b>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
