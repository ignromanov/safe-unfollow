import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { ExportSheet } from '@/components/export/ExportSheet';
import { WrapButton } from '@/components/ui/wrap-button';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { ManualEntryState } from '@/components/pro/ProSheet';
import type { ProPlan } from '@/lib/export/pro-plans';
import { revalidateNow } from '@/lib/export/pro-validation';
import { getCustomerPortalUrl, getProPlan, getStoredLicense } from '@/lib/export/unlock';
import { wasProTurnedOnThisPage } from '@/lib/pro/apply-pro-now';
import { setProChecking } from '@/lib/pro/pro-motion';

import { ProMark } from './ProMark';
import { NewTabHint } from '@/components/NewTabHint';

export interface ProStatusDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Swap this browser to another key: manual entry. */
  onEnterKey: () => void;
  /** Key entry's chunk: `loading` keeps this dialog up with the action busy. */
  manualEntry?: ManualEntryState;
}

const PLAN_KEY = {
  month: 'pro.sheet.plan.month',
  year: 'pro.sheet.plan.year',
  lifetime: 'pro.status.planLifetime',
} as const satisfies Record<ProPlan, string>;

const WORKS = ['export', 'cleanup', 'lists', 'sort', 'adFree'] as const;

/**
 * "Your Pro" (design system: ProStatus): what a Pro owner meets from the header
 * instead of the sale. Proof and housekeeping, never an upsell: a filled spark
 * tile, the pass, what works now, the key masked to its last four.
 * No end date anywhere: the public `validate` answers only `{valid}`, and a
 * date estimated from activation is wrong on every browser activated later.
 * Opening it checks the key with Dodo; while that runs the sheet says so and the
 * header chip loops, and a key the check ends closes it for the lapsed banner.
 */
export function ProStatusDialog({
  open,
  onOpenChange,
  onEnterKey,
  manualEntry = 'idle',
}: ProStatusDialogProps) {
  const { t } = useTranslation('common');
  const portal = getCustomerPortalUrl();
  const plan = getProPlan();
  const key = getStoredLicense()?.key;
  const [checking, setChecking] = useState(open);
  // Read from the effect, so a parent's new callback each render does not re-run the check.
  const onOpenChangeRef = useRef(onOpenChange);
  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  });

  useEffect(() => {
    if (!open) return;
    let live = true;
    setChecking(true);
    setProChecking(true);
    revalidateNow()
      .catch(() => 'unchecked' as const)
      .then(outcome => {
        if (!live) return;
        setProChecking(false);
        setChecking(false);
        if (outcome === 'revoked') onOpenChangeRef.current(false);
      });
    return () => {
      live = false;
      setProChecking(false);
    };
  }, [open]);

  return (
    <ExportSheet open={open} onOpenChange={onOpenChange}>
      <DialogHeader className="gap-1.5 pe-8 text-start">
        <span className="mb-1.5 grid size-12 place-items-center rounded-2xl bg-pro-bg">
          <ProMark variant="filled" className="size-6" />
        </span>
        <DialogTitle className="font-display text-xl leading-7 font-extrabold">
          {t('pro.status.title')}
        </DialogTitle>
        {plan ? (
          <p className="text-sm leading-5 text-muted-foreground">
            {t('pro.status.meta', { plan: t(PLAN_KEY[plan]) })}
          </p>
        ) : null}
        <DialogDescription>{t('pro.status.body')}</DialogDescription>
        {/* Always mounted, so the announcement is heard and the line does not jump. */}
        <p role="status" className="min-h-4 text-xs leading-4 text-muted-foreground">
          {checking ? t('pro.status.checking') : null}
        </p>
      </DialogHeader>

      <ul className="flex flex-col">
        {WORKS.map(item => (
          <li
            key={item}
            className="flex min-h-11 items-center gap-3 border-b border-border py-2 text-sm last:border-b-0"
          >
            <ProMark variant="filled" className="size-4" />
            <span className="grow font-medium">{t(`pro.sheet.included.${item}`)}</span>
            <span className="max-w-1/2 shrink-0 text-end text-xs font-bold text-pro-fg">
              {t(
                item === 'adFree' && wasProTurnedOnThisPage()
                  ? 'pro.status.state.adFreeNextLoad'
                  : `pro.status.state.${item}`
              )}
            </span>
          </li>
        ))}
      </ul>

      {key ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3">
          <span className="text-xs font-semibold text-muted-foreground">
            {t('pro.status.keyLabel')}
          </span>
          <span dir="ltr" className="font-mono text-sm">
            {/* Masked to its last four, as on the activation screen; never in full. */}
            {`${'•'.repeat(8)}${key.slice(-4)}`}
          </span>
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        {portal ? (
          <a
            href={portal}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-border bg-card px-5 text-sm font-semibold text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t('pro.status.portal')}
            <NewTabHint />
          </a>
        ) : null}
        <WrapButton
          variant="ghost"
          size="lg"
          onClick={onEnterKey}
          aria-busy={manualEntry === 'loading'}
          className="min-h-11 gap-1.5 rounded-2xl text-sm font-semibold text-muted-foreground"
        >
          {manualEntry === 'loading' ? (
            <span className="animate-spin motion-reduce:animate-none">
              <Loader2 className="size-4" aria-hidden="true" />
            </span>
          ) : null}
          {t('pro.status.otherKey')}
        </WrapButton>
        {manualEntry === 'failed' ? (
          <p role="alert" className="text-center text-sm leading-5 text-destructive-text">
            {t('pro.loadFailed')}
          </p>
        ) : null}
      </div>
    </ExportSheet>
  );
}
