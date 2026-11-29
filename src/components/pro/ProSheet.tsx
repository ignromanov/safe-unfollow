import { Check, Loader2, X } from 'lucide-react';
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

const SOON: readonly SoonFeature[] = [
  'queue',
  'no_daily_limit',
  'suggestions',
  'smart_lists',
  'date_sort',
];

const PASSES: readonly PassPlan[] = ['month', 'year'];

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

  return (
    <ExportSheet open={open} onOpenChange={handleOpenChange} showCloseButton={false}>
      <DialogClose
        className={cn(DIALOG_CLOSE_CONTROL_CLASS, 'absolute top-1 end-1')}
        aria-label={t('pro.sheet.close')}
      >
        <X aria-hidden="true" />
      </DialogClose>

      <DialogHeader className="pe-8 text-start">
        <DialogTitle className="text-xl leading-7 text-balance">{t(TITLE_KEY[source])}</DialogTitle>
      </DialogHeader>

      <ul className="flex flex-col gap-2 text-sm">
        {(['export', 'adFree'] as const).map(item => (
          <li key={item} className="flex items-start gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-emerald-500" aria-hidden="true" />
            <span>{t(`pro.sheet.included.${item}`)}</span>
          </li>
        ))}
      </ul>

      <section aria-labelledby="pro-soon-heading" className="flex flex-col gap-1">
        <h3
          id="pro-soon-heading"
          className="text-[11px] leading-4 font-medium tracking-[0.04em] text-muted-foreground uppercase"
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
                  onClick={() => toggleSoon(feature)}
                  className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md text-start text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <span
                    aria-hidden="true"
                    className="size-3.5 shrink-0 rounded-full border border-muted-foreground"
                  />
                  <span className="grow">{t(`pro.sheet.soon.${feature}.title`)}</span>
                  <span className="inline-flex shrink-0 items-center rounded-full border border-border bg-background px-2 py-0.5 text-[11px] leading-4 font-bold">
                    {t('pro.sheet.soonTag')}
                  </span>
                </button>
                {isExpanded ? (
                  <p className="ps-5.5 pb-2 text-xs leading-normal text-muted-foreground">
                    {t(`pro.sheet.soon.${feature}.hint`)}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">{t('pro.sheet.planLegend')}</legend>
        {PASSES.map(pass => (
          <label
            key={pass}
            className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-border bg-background px-4 py-2 has-[:checked]:border-2 has-[:checked]:border-primary has-[:checked]:bg-primary/8 has-[:checked]:px-[15px] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
          >
            <input
              type="radio"
              name="pro-pass"
              value={pass}
              checked={plan === pass}
              onChange={() => choosePlan(pass)}
              className="size-5 shrink-0 cursor-pointer appearance-none rounded-full border-2 border-muted-foreground outline-none checked:border-primary checked:bg-[radial-gradient(circle,var(--color-primary)_5px,transparent_6px)]"
            />
            <span className="flex grow flex-col">
              <span className="text-sm font-semibold">{t(`pro.sheet.plan.${pass}`)}</span>
              {pass === 'year' ? (
                <span className="text-xs text-muted-foreground">
                  {t('pro.sheet.plan.yearNote')}
                </span>
              ) : null}
            </span>
            <span className="text-base font-bold tabular-nums">
              {formatPassPrice(pass, i18n.language)}
            </span>
          </label>
        ))}
      </fieldset>

      <div className="flex flex-col gap-1">
        <Button
          size="lg"
          onClick={() => startCheckout(i18n.language, plan, source, rowCount)}
          disabled={isOpening}
          aria-busy={isOpening}
          className="min-h-12 touch-manipulation rounded-2xl px-5 text-base font-bold shadow-2xl shadow-primary/30"
        >
          {isOpening ? (
            <span className="animate-spin motion-reduce:animate-none">
              <Loader2 className="h-4 w-4" aria-hidden="true" />
            </span>
          ) : null}
          {t(PAY_KEY[checkoutState], { price: formatPassPrice(plan, i18n.language) })}
        </Button>
        {isOpening ? (
          <p role="status" className="text-center text-xs leading-normal text-foreground">
            {t('pro.sheet.handoff')}
          </p>
        ) : null}
        {checkoutState === 'failed' ? (
          <p role="alert" className="text-center text-xs leading-normal text-destructive">
            {t('pro.sheet.failedCause')}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-4 text-center text-xs leading-normal text-muted-foreground">
        <p>{t('pro.sheet.currencyNote')}</p>
        <DialogDescription className="text-xs leading-normal">
          {t('pro.sheet.terms')}
        </DialogDescription>
      </div>

      <button
        type="button"
        onClick={onManualEntry}
        className="min-h-11 cursor-pointer justify-self-center rounded-sm px-1 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {t('pro.sheet.havePurchase')}
      </button>
    </ExportSheet>
  );
}
