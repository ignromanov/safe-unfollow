import { Ban, Download, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { ProSheetSource } from '@/lib/export/pro-plans';
import { cn } from '@/lib/utils';

type Included = 'export' | 'adFree';

const ICON: Record<Included, LucideIcon> = { export: Download, adFree: Ban };

/** The reason you came goes first (design system: ProPaywallSheet). */
function orderFor(source: ProSheetSource): readonly Included[] {
  return source === 'ads' ? ['adFree', 'export'] : ['export', 'adFree'];
}

/**
 * What Pro includes today, as ProPaywallSheet benefit rows: a 36px icon tile and a
 * 14px 600 title. The lead row sits on `pro-bg` with a gradient-filled tile; the
 * others get a `muted` tile with a `pro-fg` icon.
 */
export function ProBenefitRows({ source }: { source: ProSheetSource }) {
  const { t } = useTranslation('common');

  return (
    <ul className="flex flex-col gap-1">
      {orderFor(source).map((item, index) => {
        const Icon = ICON[item];
        const lead = index === 0;
        return (
          <li
            key={item}
            className={cn(
              '-mx-2.5 flex items-center gap-3 rounded-[14px] px-2.5 py-2',
              lead && 'bg-pro-bg'
            )}
          >
            <span
              className={cn(
                'grid size-9 shrink-0 place-items-center rounded-[10px]',
                lead ? 'bg-gradient-brand text-white' : 'bg-muted text-pro-fg'
              )}
            >
              <Icon className="size-[18px]" aria-hidden="true" />
            </span>
            <span className="min-w-0 grow text-sm leading-5 font-semibold">
              {t(`pro.sheet.included.${item}`)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
