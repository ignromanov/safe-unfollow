import { Loader2, ShieldCheck, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ExportSheet } from '@/components/export/ExportSheet';
import { Button } from '@/components/ui/button';
import {
  DIALOG_CLOSE_CONTROL_CLASS,
  DialogClose,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useProExport } from '@/hooks/useProExport';
import {
  DEFAULT_PASS,
  formatPassPrice,
  type PassPlan,
  type ProSheetSource,
} from '@/lib/export/pro-plans';
import { analytics } from '@/lib/stats';
import { cn } from '@/lib/utils';
import { proTelemetry, type SoonFeature } from '@/lib/stats/pro-events';

import { ProBenefitRows } from './ProBenefitRows';
import { ProMark } from './ProMark';
import { ProPassPicker } from './ProPassPicker';

const SOON: readonly SoonFeature[] = [
  'queue',
  'no_daily_limit',
  'suggestions',
  'smart_lists',
  'date_sort',
];

/** Only the title changes with the way in (design §5.3). */
const TITLE_KEY = {
  header: 'pro.sheet.title.header',
  expired: 'pro.sheet.title.header',
  export: 'pro.sheet.title.export',
  ads: 'pro.sheet.title.ads',
} as const satisfies Record<ProSheetSource, string>;

const PAY_KEY = {
  idle: 'pro.sheet.pay',
  opening: 'pro.sheet.opening',
  failed: 'pro.sheet.failed',
} as const;

export interface ProSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  source: ProSheetSource;
  /** Rows in the view the free sample was cut from — export path only. */
  rowCount?: number;
  /** "Already purchased?" — a purchase path, so it never counts as a dismissal. */
  onManualEntry: () => void;
}

/**
 * The one Pro screen (v1.8 · 06). Layout from the PR #344 mockups (bottom sheet
 * below 640px, 56px pass rows, 48px pay button); content from design §5.3: two
 * things Pro includes now, five greyed "soon" rows, two passes in dollars with
 * the 30 days preselected. No dates, timers, struck-through prices or rival
 * comparison. It never opens itself: only `openProSheet` mounts it.
 */
export function ProSheet({ open, onOpenChange, source, rowCount, onManualEntry }: ProSheetProps) {
  const { t, i18n } = useTranslation('common');
  const { checkoutState, startCheckout, resetCheckout } = useProExport();
  const [plan, setPlan] = useState<PassPlan>(DEFAULT_PASS);
  const [expanded, setExpanded] = useState<SoonFeature | null>(null);
  // One view per opening: ProSheetMount keys each request, so a new opening is
  // a new mount and re-renders of this one do not count again.
  const viewedRef = useRef(false);

  useEffect(() => {
    if (!open || viewedRef.current) return;
    viewedRef.current = true;
    analytics.paywallView(i18n.language, source, rowCount);
  }, [open, i18n.language, source, rowCount]);

  // Radix calls this for the close button, Escape and the overlay only; paying
  // navigates away and key entry calls onManualEntry, so neither is a dismissal.
  const handleOpenChange = (next: boolean): void => {
    if (!next) {
      analytics.paywallDismiss(i18n.language, source, rowCount);
      resetCheckout();
    }
    onOpenChange(next);
  };

  const toggleSoon = (feature: SoonFeature): void => {
    if (expanded === feature) {
      setExpanded(null);
      return;
    }
    setExpanded(feature);
    proTelemetry.featureInterest(feature);
  };

  const choosePlan = (next: PassPlan): void => {
    setPlan(next);
    proTelemetry.planSelect(next);
  };

  const isOpening = checkoutState === 'opening';

  // Layout from the design system's ProPaywallSheet: Pro chip and close, title,
  // benefit rows (lead first), PassPicker, then a footer under a hairline with the
  // CTA, the trust line, the terms and the key link. Content stays design §5.3.
  return (
    <ExportSheet open={open} onOpenChange={handleOpenChange} showCloseButton={false}>
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <span className="pro-chip pro-outline h-8 [--pro-ground:var(--background)]">
            <ProMark />
            Pro
          </span>
          <DialogClose
            className={cn(DIALOG_CLOSE_CONTROL_CLASS, '-me-2.5 text-muted-foreground opacity-100')}
            aria-label={t('pro.sheet.close')}
          >
            <X className="size-5" aria-hidden="true" />
          </DialogClose>
        </div>

        <DialogHeader className="text-start">
          <DialogTitle className="font-display text-[26px] leading-8 font-extrabold tracking-[-0.04em] text-balance">
            {t(TITLE_KEY[source])}
          </DialogTitle>
        </DialogHeader>

        <ProBenefitRows source={source} />

        <SoonList expanded={expanded} onToggle={toggleSoon} />

        <ProPassPicker plan={plan} onChange={choosePlan} />

        <div className="flex flex-col gap-2.5 border-t border-border pt-3">
          <Button
            size="lg"
            onClick={() => startCheckout(i18n.language, plan, source, rowCount)}
            disabled={isOpening}
            aria-busy={isOpening}
            className="min-h-13 touch-manipulation gap-2 rounded-2xl px-5 text-base font-bold shadow-[0_8px_24px_color-mix(in_oklch,var(--primary)_35%,transparent)] disabled:shadow-none"
          >
            {isOpening ? (
              <span className="animate-spin motion-reduce:animate-none">
                <Loader2 className="size-[18px]" aria-hidden="true" />
              </span>
            ) : (
              <Sparkles className="size-[18px]" aria-hidden="true" />
            )}
            {t(PAY_KEY[checkoutState], { price: formatPassPrice(plan, i18n.language) })}
          </Button>
          {checkoutState === 'failed' ? (
            <p role="alert" className="text-center text-sm leading-5 text-destructive-text">
              {t('pro.sheet.failedCause')}
            </p>
          ) : null}
          {isOpening ? (
            <p role="status" className="sr-only">
              {t('pro.sheet.handoff')}
            </p>
          ) : null}
          <p className="flex gap-2 text-xs leading-[17px]" aria-hidden={isOpening || undefined}>
            <ShieldCheck className="mt-px size-[18px] shrink-0 text-success" aria-hidden="true" />
            <span>{t('pro.sheet.handoff')}</span>
          </p>
          <div className="flex flex-col gap-1 text-center text-xs leading-[17px] text-muted-foreground">
            <DialogDescription className="text-xs leading-[17px]">
              {t('pro.sheet.terms')}
            </DialogDescription>
            <p>{t('pro.sheet.currencyNote')}</p>
          </div>
          <button
            type="button"
            onClick={onManualEntry}
            className="min-h-11 cursor-pointer self-center rounded-sm px-1 text-[13px] font-medium text-primary-strong hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t('pro.sheet.havePurchase')}
          </button>
        </div>
      </div>
    </ExportSheet>
  );
}

interface SoonListProps {
  expanded: SoonFeature | null;
  onToggle: (feature: SoonFeature) => void;
}

/** The five greyed "soon" rows (design §5.3), headed like the sheet's section label. */
function SoonList({ expanded, onToggle }: SoonListProps) {
  const { t } = useTranslation('common');

  return (
    <section aria-labelledby="pro-soon-heading" className="flex flex-col gap-1">
      <h3
        id="pro-soon-heading"
        className="font-sans text-xs leading-4 font-bold tracking-[0.06em] text-muted-foreground uppercase"
      >
        {t('pro.sheet.soonHeading')}
      </h3>
      <ul className="flex flex-col">
        {SOON.map(feature => {
          const isExpanded = expanded === feature;
          return (
            <li key={feature}>
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => onToggle(feature)}
                className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md text-start text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                {/* Not available yet: the Ended look of the mark, muted, no gradient. */}
                <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-muted">
                  <Sparkles className="size-4" aria-hidden="true" />
                </span>
                <span className="grow">{t(`pro.sheet.soon.${feature}.title`)}</span>
                <span className="inline-flex h-[22px] shrink-0 items-center rounded-full bg-muted px-2 text-[11px] leading-none font-bold">
                  {t('pro.sheet.soonTag')}
                </span>
              </button>
              {isExpanded ? (
                <p className="ps-12 pb-2 text-xs leading-[17px] text-muted-foreground">
                  {t(`pro.sheet.soon.${feature}.hint`)}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
