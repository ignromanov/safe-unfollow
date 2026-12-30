import { Loader2, ShieldCheck, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ExportSheet } from '@/components/export/ExportSheet';
import {
  DIALOG_CLOSE_CONTROL_CLASS,
  DialogClose,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { WrapButton } from '@/components/ui/wrap-button';
import { useProExport } from '@/hooks/useProExport';
import {
  DEFAULT_PASS,
  formatPassPrice,
  type PassPlan,
  type ProSheetSource,
} from '@/lib/export/pro-plans';
import { HANDOFF_KEY, proPurposeOf } from '@/lib/pro/pro-purpose';
import { SUPPORT_EMAIL } from '@/lib/export/support-email';
import { cn } from '@/lib/utils';
import { proTelemetry, type SoonFeature } from '@/lib/stats/pro-events';

import { ProBenefitRows } from './ProBenefitRows';
import { IncompleteFileLine } from './IncompleteFileLine';
import { ProCheckoutOpening } from './ProCheckoutOpening';
import { ProMark } from './ProMark';
import { ProPassPicker } from './ProPassPicker';
import { ProSoonList } from './ProSoonList';

/** Title and subtitle change with the way in (design §5.3, ProPaywallSheet). */
const TITLE_KEY = {
  header: 'pro.sheet.title.header',
  expired: 'pro.sheet.title.expired',
  export: 'pro.sheet.title.export',
  ads: 'pro.sheet.title.ads',
  quota: 'pro.sheet.title.quota',
  sort: 'pro.sheet.title.sort',
} as const satisfies Record<ProSheetSource, string>;

const SUBTITLE_KEY = {
  header: 'pro.sheet.subtitle.header',
  expired: 'pro.sheet.subtitle.expired',
  export: 'pro.sheet.subtitle.export',
  ads: 'pro.sheet.subtitle.ads',
  quota: 'pro.sheet.subtitle.quota',
  sort: 'pro.sheet.subtitle.sort',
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
  /** Free daily unfollow mark limit for this account (5 young, 10 standard) — quota path. */
  dailyLimit?: number;
  /** Opened from the free export's receipt. Absent: any other way in. */
  afterSave?: true;
  /** "Already purchased?" — a purchase path, so it never counts as a dismissal. */
  onManualEntry: () => void;
  /** Key entry's chunk: `loading` keeps this sheet up with the link busy. */
  manualEntry?: ManualEntryState;
}

/**
 * The one Pro screen (v1.8 · 06, extended in v1.9). Layout from the design
 * system's ProPaywallSheet and, while the payment page opens, ProCheckout step 1:
 * what Pro includes now, the greyed "soon" rows, and two passes pinned
 * with the pay button, the 30-day pass preselected. No dates, timers, struck-through
 * prices or rival comparison (the card's rival line waits for lumen-cro). Only
 * `openProSheet` mounts it.
 */
/** Where "Already purchased?" / "Enter another key" stands while its dialog loads. */
export type ManualEntryState = 'idle' | 'loading' | 'failed';

export function ProSheet({
  open,
  onOpenChange,
  source,
  rowCount,
  dailyLimit,
  afterSave,
  onManualEntry,
  manualEntry = 'idle',
}: ProSheetProps) {
  const { t, i18n } = useTranslation('common');
  const { checkoutState, startCheckout, resetCheckout } = useProExport();
  const effectiveDailyLimit = dailyLimit ?? 10;
  const [plan, setPlan] = useState<PassPlan>(DEFAULT_PASS);
  const [expanded, setExpanded] = useState<SoonFeature | null>(null);
  // One view per opening: ProSheetMount keys each request, so a new opening is
  // a new mount and re-renders of this one do not count again.
  const viewedRef = useRef(false);
  const openedAtRef = useRef(0);
  // Here and not in ProSoonList: the list unmounts while checkout opens.
  const soonOpenedRef = useRef(false);

  useEffect(() => {
    if (!open || viewedRef.current) return;
    viewedRef.current = true;
    openedAtRef.current = performance.now();
    proTelemetry.paywallView(i18n.language, source, rowCount, afterSave);
  }, [open, i18n.language, source, rowCount, afterSave]);

  // Radix calls this for the close button, Escape and the overlay only; paying
  // navigates away and key entry calls onManualEntry, so neither is a dismissal.
  const handleOpenChange = (next: boolean): void => {
    if (!next) {
      const openMs = performance.now() - openedAtRef.current;
      proTelemetry.paywallDismiss(i18n.language, source, plan, openMs, rowCount, afterSave);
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

  const countSoonOpen = (): void => {
    if (soonOpenedRef.current) return;
    soonOpenedRef.current = true;
    proTelemetry.soonExpand(source);
  };

  const choosePlan = (next: PassPlan): void => {
    setPlan(next);
    proTelemetry.planSelect(next);
  };

  const isOpening = checkoutState === 'opening';

  const price = formatPassPrice(plan, i18n.language);

  return (
    <ExportSheet open={open} onOpenChange={handleOpenChange} showCloseButton={false}>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2">
            <span className="pro-chip pro-outline pro-run-twice h-8">
              <ProMark />
              {t('pro.header.button')}
            </span>
            <span className="text-xs leading-snug text-muted-foreground">
              {t('pro.sheet.forApp')}
            </span>
          </span>
          <DialogClose
            className={cn(DIALOG_CLOSE_CONTROL_CLASS, '-me-2.5 text-muted-foreground opacity-100')}
            aria-label={t('pro.sheet.close')}
          >
            <X className="size-5" aria-hidden="true" />
          </DialogClose>
        </div>

        <DialogHeader className="gap-1.5 text-start">
          <DialogTitle className="font-display text-2xl leading-[1.25] font-extrabold text-balance">
            {t(TITLE_KEY[source])}
          </DialogTitle>
          {/* Read out, not drawn: the title and the lead benefit row already say it, and
              its lines pushed the rows below the fold on a phone. */}
          <DialogDescription className="sr-only">
            {source === 'quota'
              ? t(SUBTITLE_KEY.quota, { limit: effectiveDailyLimit })
              : t(SUBTITLE_KEY[source])}
          </DialogDescription>
        </DialogHeader>

        {isOpening ? (
          <ProCheckoutOpening plan={plan} source={source} />
        ) : (
          <>
            <IncompleteFileLine source={source} />
            <ProBenefitRows source={source} rowCount={rowCount} dailyLimit={effectiveDailyLimit} />
            <ProSoonList expanded={expanded} onToggle={toggleSoon} onOpen={countSoonOpen} />
            <p className="text-center text-xs leading-snug text-muted-foreground">
              {t('pro.sheet.currencyNote')}
            </p>
            <RefundLine />
            <p className="flex gap-2 text-xs leading-snug">
              <ShieldCheck className="mt-px size-4.5 shrink-0 text-success" aria-hidden="true" />
              <span>{t(HANDOFF_KEY[proPurposeOf(source)])}</span>
            </p>
          </>
        )}

        {/* Pinned: the passes, their terms, pay and the key link stay on screen when the
            sheet scrolls. The passes belong here because a real phone always scrolls:
            browser bars take the height a bare 390x844 viewport has, and the choice
            used to sit under the fold beside a button that named one price.
            Sticky bottom is measured from the scrollport's padding edge, so the bar's
            offset and negative margin equal the sheet's bottom padding: stuck, it
            reaches the edge and nothing shows under it. Its own padding is smaller:
            the 44px key link carries the air. */}
        <div className="sticky -bottom-[calc(1.75rem+env(safe-area-inset-bottom))] -mx-5 -mb-[calc(1.75rem+env(safe-area-inset-bottom))] flex flex-col gap-1 border-t border-border bg-card px-5 pt-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] sm:-bottom-6 sm:-mx-6 sm:-mb-6 sm:px-6 sm:pb-2">
          {isOpening ? null : (
            <div className="flex flex-col gap-1.5 pb-2">
              <ProPassPicker plan={plan} onChange={choosePlan} />
              <p className="text-center text-xs leading-snug text-muted-foreground">
                {t('pro.sheet.terms')}
              </p>
            </div>
          )}
          <WrapButton
            size="lg"
            onClick={() => startCheckout(i18n.language, plan, source, rowCount, afterSave)}
            disabled={isOpening}
            aria-busy={isOpening}
            className="min-h-13 touch-manipulation gap-2 rounded-2xl px-5 text-base font-bold shadow-[0_8px_24px_color-mix(in_oklch,var(--primary)_35%,transparent)] disabled:shadow-none"
          >
            {isOpening ? (
              <span className="animate-spin motion-reduce:animate-none">
                <Loader2 className="size-4.5" aria-hidden="true" />
              </span>
            ) : (
              <Sparkles className="size-4.5" aria-hidden="true" />
            )}
            {t(PAY_KEY[checkoutState], { pass: t(`pro.sheet.plan.${plan}`), price })}
          </WrapButton>
          {checkoutState === 'failed' ? (
            <p role="alert" className="text-center text-sm leading-5 text-destructive-text">
              {t('pro.sheet.failedCause')}
            </p>
          ) : null}
          {isOpening ? (
            <DialogClose className="min-h-11 cursor-pointer rounded-2xl text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
              {t('pro.sheet.notNow')}
            </DialogClose>
          ) : (
            <>
              <button
                type="button"
                onClick={onManualEntry}
                aria-busy={manualEntry === 'loading'}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 self-center rounded-sm px-1 text-sm font-medium text-primary-strong hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {manualEntry === 'loading' ? (
                  <span className="animate-spin motion-reduce:animate-none">
                    <Loader2 className="size-3.5" aria-hidden="true" />
                  </span>
                ) : null}
                {t('pro.sheet.havePurchase')}
              </button>
              {manualEntry === 'failed' ? (
                <p role="alert" className="text-center text-sm leading-5 text-destructive-text">
                  {t('pro.loadFailed')}
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>
    </ExportSheet>
  );
}

/** An invisible separator, so the address can be split out of one whole sentence. */
const EMAIL_SLOT = String.fromCodePoint(0x2063);

/**
 * The refund promise where the buyer pays (velum-cdpo, v1.8 В5), with the address
 * as a mailto link. ToS §2.1 carries the binding window; v1.8 task 07b aligns it.
 */
function RefundLine() {
  const { t } = useTranslation('common');
  const [before, after = ''] = t('pro.sheet.refund', { email: EMAIL_SLOT }).split(EMAIL_SLOT);

  return (
    <p className="text-center text-xs leading-snug text-muted-foreground">
      {before}
      <a href={`mailto:${SUPPORT_EMAIL}`} className="text-primary-strong hover:underline">
        {SUPPORT_EMAIL}
      </a>
      {after}
    </p>
  );
}
