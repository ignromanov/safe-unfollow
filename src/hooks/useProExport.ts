/**
 * Pro Export state: feature gating, unlock status, and checkout kickoff.
 *
 * The license redirect-back is captured elsewhere (in Layout, a parent), so
 * its effect runs after this hook's first render — hence useSyncExternalStore
 * rather than a one-shot snapshot.
 */

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import {
  buildCheckoutUrl,
  isExportFeatureEnabled,
  isExportUnlocked,
  subscribeUnlock,
} from '@/lib/export/unlock';
import type { PassPlan, ProSheetSource } from '@/lib/export/pro-plans';
import { rememberCheckoutSource } from '@/lib/pro/checkout-source';
import type { ProSheetTrigger } from '@/lib/pro/pro-sheet-opener';
import { analytics } from '@/lib/stats';

/**
 * What the checkout control is doing, as something it can be asked.
 *
 * There was no such question before: the press set `location.href` and the
 * button carried on looking pressable for however long the navigation took.
 * Two of the six real checkout sessions in the product's history tapped again
 * at 1.0-1.3s (GH#38) — too slow for a double-firing handler and too fast for
 * a considered retry, which is the signature of a control that acknowledges
 * nothing.
 */
export type CheckoutState = 'idle' | 'opening' | 'failed';

export interface UseProExportResult {
  isEnabled: boolean;
  isUnlocked: boolean;
  checkoutState: CheckoutState;
  /**
   * The caller supplies the pass, the source and the dimensions because this
   * hook holds none of them. The pass picks the product the link opens; the
   * rest ride on `checkout_start` so the funnel splits by where the sheet was
   * opened and by locale. `rowCount` only on the export path — see events.ts.
   */
  startCheckout: (
    locale: string,
    plan: PassPlan,
    source: ProSheetSource,
    rowCount?: number,
    trigger?: ProSheetTrigger
  ) => void;
  /** Returns the control to `idle` — for a modal that closed and may reopen. */
  resetCheckout: () => void;
}

/**
 * How long a redirect may take before the control comes back with a cause.
 *
 * Long enough that a slow redirect on a 3G connection is not called a failure,
 * short enough that a navigation which never happens does not leave a
 * permanently busy button. Never a silent return to `idle`: a control that
 * goes back to looking pressable without saying why teaches the reader to
 * press it again, which is the behaviour this whole state machine exists to
 * stop.
 */
const CHECKOUT_TIMEOUT_MS = 8_000;

// Module-level so the store identity stays stable across renders.
const getUnlockSnapshot = (): boolean => isExportFeatureEnabled() && isExportUnlocked();
const getServerUnlockSnapshot = (): boolean => false;

export function useProExport(): UseProExportResult {
  const isEnabled = isExportFeatureEnabled();
  const isUnlocked = useSyncExternalStore(
    subscribeUnlock,
    getUnlockSnapshot,
    getServerUnlockSnapshot
  );
  const [checkoutState, setCheckoutState] = useState<CheckoutState>('idle');
  const timeoutRef = useRef<number | null>(null);
  // A ref, not `checkoutState`: two presses in the same tick both read the
  // state from before the re-render and both start a checkout. The button is
  // disabled while opening, so React blocks the second press in practice — but
  // that makes the guard a property of how the consumer renders, and the count
  // this protects is the one funnel step we can act on. Same reason
  // ResultsExportControls guards its build with `isRunningRef`: state says what
  // to draw, a ref says what is already running.
  const isOpeningRef = useRef(false);

  const clearPendingTimeout = (): void => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  // The timer outlives the component when the reader dismisses mid-redirect.
  useEffect(() => clearPendingTimeout, []);

  // A page restored from the back/forward cache is, by definition, one the
  // reader navigated back to — so nothing this hook believes about an in-flight
  // redirect is still true. The timer was frozen rather than cancelled (the
  // project keeps bfcache eligible on purpose: useEventQueueFlush declines
  // `beforeunload`/`unload` for exactly this reason), and on resume it would
  // tell a reader who chose to come back that the payment page failed to load.
  //
  // `persisted` is the whole condition. `pageshow` also fires on an ordinary
  // load — including the one that brings a paying reader back with
  // `?license_key=` — and there the redirect did happen, so there is nothing to
  // take back.
  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent): void => {
      if (!event.persisted) return;
      clearPendingTimeout();
      // The ref, not only the state: `startCheckout` returns early while it is
      // set, so clearing the state alone would leave the button drawn as
      // pressable and refusing to act.
      isOpeningRef.current = false;
      setCheckoutState('idle');
    };

    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);

  const startCheckout = (
    locale: string,
    plan: PassPlan,
    source: ProSheetSource,
    rowCount?: number,
    trigger?: ProSheetTrigger
  ): void => {
    if (isOpeningRef.current) return;

    // The locale and device class `checkout_start` also carries, handed to the
    // processor as metadata so a settled payment can be joined back to the
    // paywall view that produced it. `rowCount` stays out of that link and
    // reaches only our own event below — see buildCheckoutUrl's note.
    const checkoutUrl = buildCheckoutUrl(locale, plan);
    if (!checkoutUrl) {
      // Not a bare `return`: the state machine has no hole through which a
      // press can produce nothing. An unset VITE_DODO_CHECKOUT_URL disables the
      // feature before the paywall mounts, but an unset pass product id does
      // not, and lands here — a named failure rather than the old $7 product.
      setCheckoutState('failed');
      return;
    }

    isOpeningRef.current = true;
    setCheckoutState('opening');

    // After the guard, never before: an event reporting a checkout that never
    // started would inflate the only funnel step we can act on.
    analytics.checkoutStart(locale, source, plan, rowCount, trigger);
    rememberCheckoutSource(source);

    timeoutRef.current = window.setTimeout(() => {
      isOpeningRef.current = false;
      setCheckoutState('failed');
    }, CHECKOUT_TIMEOUT_MS);

    window.location.href = checkoutUrl;
  };

  const resetCheckout = (): void => {
    clearPendingTimeout();
    isOpeningRef.current = false;
    setCheckoutState('idle');
  };

  return { isEnabled, isUnlocked, checkoutState, startCheckout, resetCheckout };
}
