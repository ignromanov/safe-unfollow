import { ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { formatPassPrice, type PassPlan, type ProSheetSource } from '@/lib/export/pro-plans';
import { HANDOFF_KEY, proPurposeOf } from '@/lib/pro/pro-purpose';

import { ProMark } from './ProMark';

/**
 * ProCheckout step 1 (design system): while the payment page opens, the sheet's
 * body is replaced by what is being bought and what the payment page gets. The
 * shield line is verbatim from the design and velum-cdpo's to change.
 */
export function ProCheckoutOpening({ plan, source }: { plan: PassPlan; source: ProSheetSource }) {
  const { t, i18n } = useTranslation('common');

  return (
    <>
      <div className="flex items-center gap-3 rounded-2xl bg-pro-bg p-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-card">
          <ProMark />
        </span>
        <span className="flex min-w-0 grow flex-col">
          <span className="text-sm leading-5 font-semibold">
            {t('pro.header.button')} · {t(`pro.sheet.plan.${plan}`)}
          </span>
          <span className="text-xs leading-[17px] text-muted-foreground">
            {t('pro.sheet.summaryTerms')}
          </span>
        </span>
        <span className="font-display shrink-0 text-[17px] font-extrabold tabular-nums">
          {formatPassPrice(plan, i18n.language)}
        </span>
      </div>
      <div role="status" className="flex flex-col gap-2">
        <p className="flex gap-2 text-base leading-6 font-semibold">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
          <span>{t(HANDOFF_KEY[proPurposeOf(source)])}</span>
        </p>
        <p className="ps-7 text-xs leading-[17px] text-muted-foreground">
          {t('pro.sheet.handoffNote')}
        </p>
      </div>
    </>
  );
}
