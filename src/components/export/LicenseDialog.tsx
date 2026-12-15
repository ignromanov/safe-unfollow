import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { WrapButton } from '@/components/ui/wrap-button';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ExportSheet } from '@/components/export/ExportSheet';
import {
  ActivatedBody,
  ActivatingBody,
  KeyFormFooterNotes,
  ManualKeyInput,
  TerminalActions,
  TerminalErrorBody,
} from '@/components/export/LicenseDialogBodies';
import type { LicenseFailureReason } from '@/lib/export/license';
import { activateLicense, isLicenseKeyFormat } from '@/lib/export/license';
import { resolvePlan, type ProSheetSource } from '@/lib/export/pro-plans';
import {
  clearPendingLicenseKey,
  getProPlan,
  getStoredLicense,
  storeLicense,
} from '@/lib/export/unlock';
import { applyProNow } from '@/lib/pro/apply-pro-now';
import { takeCheckoutSource } from '@/lib/pro/checkout-source';
import { proPurposeOf, type ProPurpose } from '@/lib/pro/pro-purpose';
import { playProActivation, setProChecking } from '@/lib/pro/pro-motion';
import { analytics } from '@/lib/stats';

export interface LicenseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Key carried by the checkout redirect; null means "ask the user for it". */
  initialKey: string | null;
  source: 'redirect' | 'manual';
  /**
   * Where "Choose a format" goes. Absent only when nothing can receive the
   * handoff — the manual path passes it directly, the redirect mount resolves it
   * through `lib/export/export-opener.ts`, and neither has it when the results
   * view is not mounted (no list, so no format to choose one for).
   */
  onContinue?: () => void;
  /** Manual path only: the surface the purchase started from, when it has one. */
  purchaseSource?: ProSheetSource;
}

type DialogState =
  | { kind: 'form' }
  | { kind: 'activating' }
  | { kind: 'activated' }
  | { kind: 'error'; reason: LicenseFailureReason | 'format' };

type AllReasons = LicenseFailureReason | 'format';

// The two verdicts that get a screen of their own rather than a red sentence. Both are
// permanent and neither is the reader's fault, so both end in the one action that can
// actually resolve them.
const TERMINAL_REASONS = new Set<AllReasons>(['limit_reached', 'disabled', 'invalid']);

/**
 * A type predicate, not a bare `Set.has()` call — the difference matters here.
 * `ERROR_KEYS` below is keyed on exactly the non-terminal reasons, so a reader
 * who narrows `state.reason` with this function (rather than the set directly)
 * gets a compiler proof that a terminal reason can never reach `ERROR_KEYS[...]`.
 * That proof is what closed GH's `errorLimit` bug: the key used to exist for
 * `limit_reached`, which is terminal and was never read through this path —
 * dead copy that `satisfies` alone could not catch, because exhaustiveness
 * over the wrong set still type-checks.
 */
function isTerminalReason(reason: AllReasons): reason is 'limit_reached' | 'disabled' | 'invalid' {
  return TERMINAL_REASONS.has(reason);
}

// 'disabled' and 'invalid' are handled by TerminalErrorBody, not by this map — see
// isTerminalReason above. `as const` keeps the literal dot-paths so `t()` can
// type-check them below.
const ERROR_KEYS = {
  format: 'export.license.errorFormat',
  not_found: 'export.license.errorNotFound',
  invalid_input: 'export.license.errorGeneric',
  network: 'export.license.errorGeneric',
  unknown: 'export.license.errorGeneric',
} as const satisfies Record<Exclude<AllReasons, 'limit_reached' | 'disabled' | 'invalid'>, string>;

// not_found, limit_reached and disabled are permanent verdicts from Dodo —
// the same key fails the same way forever, so offering "Try again" for those
// reasons would just invite a click that cannot help.
const RETRYABLE_REASONS = new Set<AllReasons>(['invalid_input', 'network', 'unknown']);

// ProPaywallSheet / ProKeyDialog primary: 52px, radius 16, primary fill.
const PRIMARY = 'min-h-13 gap-2 rounded-2xl text-base font-bold';

interface RedirectErrorActionProps {
  retryable: boolean;
  onRetry: () => void;
  onEnterManually: () => void;
}

/** A redirect key that failed but not for good: retry it, or type it by hand. */
function RedirectErrorAction({ retryable, onRetry, onEnterManually }: RedirectErrorActionProps) {
  const { t } = useTranslation('results');

  if (retryable) {
    return (
      <WrapButton size="lg" className={PRIMARY} onClick={onRetry}>
        {t('export.license.retry')}
      </WrapButton>
    );
  }
  return (
    <WrapButton
      size="lg"
      variant="outline"
      className="min-h-12 rounded-2xl border-border bg-card text-[15px] font-semibold"
      onClick={onEnterManually}
    >
      {t('export.license.enterManually')}
    </WrapButton>
  );
}

interface LicenseFooterActionsProps {
  state: DialogState;
  isActivating: boolean;
  showManualForm: boolean;
  hasActivationKey: boolean;
  onContinue?: () => void;
  onDone: () => void;
  onSubmit: () => void;
  onRetry: () => void;
  onEnterManually: () => void;
}

// Same reason as ActivatedBody and TerminalErrorBody: this is the other half
// of LicenseDialog's render that pushed the component over the complexity
// ceiling. Every branch here is unchanged from what used to sit inline in
// DialogFooter.
function LicenseFooterActions({
  state,
  isActivating,
  showManualForm,
  hasActivationKey,
  onContinue,
  onDone,
  onSubmit,
  onRetry,
  onEnterManually,
}: LicenseFooterActionsProps) {
  const { t } = useTranslation('results');
  const isError = state.kind === 'error';
  const isRetryable = isError && RETRYABLE_REASONS.has(state.reason);
  const isTerminal = isError && isTerminalReason(state.reason);

  // ProKeyDialog: a retryable failure turns the primary into "Try again".
  const submitKey =
    isRetryable && !hasActivationKey ? 'export.license.retry' : 'export.license.submit';

  return (
    <>
      {isActivating ? (
        <WrapButton size="lg" className={PRIMARY} disabled aria-busy>
          <span className="animate-spin motion-reduce:animate-none">
            <Loader2 className="h-4 w-4" aria-hidden="true" />
          </span>
          {t('export.license.activating')}
        </WrapButton>
      ) : null}

      {!isActivating && showManualForm && !isTerminal && state.kind !== 'activated' ? (
        <>
          <WrapButton size="lg" className={PRIMARY} onClick={onSubmit}>
            {t(submitKey)}
          </WrapButton>
          <KeyFormFooterNotes />
        </>
      ) : null}

      {!isActivating && hasActivationKey && isError && !isTerminal ? (
        <RedirectErrorAction
          retryable={isRetryable}
          onRetry={onRetry}
          onEnterManually={onEnterManually}
        />
      ) : null}

      {state.kind === 'activated' ? (
        <WrapButton size="lg" className={PRIMARY} onClick={onContinue ?? onDone}>
          {onContinue ? t('export.license.continue') : t('export.license.done')}
        </WrapButton>
      ) : null}

      {isTerminal ? <TerminalActions limit={state.reason === 'limit_reached'} /> : null}
    </>
  );
}

interface LicenseBodyProps {
  state: DialogState;
  purpose: ProPurpose;
  source: 'redirect' | 'manual';
  activatedKey: string;
  showManualForm: boolean;
  inputValue: string;
  onInputChange: (value: string) => void;
}

/** Everything between the header and the footer, by state (ProKeyDialog, ProCheckout 3–4). */
function LicenseBody({
  state,
  purpose,
  source,
  activatedKey,
  showManualForm,
  inputValue,
  onInputChange,
}: LicenseBodyProps) {
  const { t } = useTranslation('results');
  const isActivating = state.kind === 'activating';
  const terminal = state.kind === 'error' && isTerminalReason(state.reason);
  const keyRejected =
    state.kind === 'error' && (state.reason === 'format' || state.reason === 'not_found');
  const setInputValue = onInputChange;

  return (
    <>
      {isActivating ? <ActivatingBody source={source} /> : null}

      {state.kind === 'activated' ? (
        <ActivatedBody
          activatedKey={activatedKey}
          plan={getProPlan() ?? 'lifetime'}
          purpose={purpose}
        />
      ) : null}

      {terminal && state.kind === 'error' ? <TerminalErrorBody reason={state.reason} /> : null}

      {showManualForm && state.kind !== 'activating' && state.kind !== 'activated' && !terminal ? (
        <ManualKeyInput value={inputValue} onChange={setInputValue} invalid={keyRejected} />
      ) : null}

      {state.kind === 'error' && !isTerminalReason(state.reason) ? (
        <p role="alert" className="text-sm leading-5 text-destructive-text">
          {t(ERROR_KEYS[state.reason])}
        </p>
      ) : null}
    </>
  );
}

/**
 * Activation surface for both entry points: the post-checkout redirect (key in
 * hand, activate on mount) and manual entry on a second device.
 *
 * This is the only place in the app where a paid user can be left with nothing
 * after handing over money, so every failure path ends in a visible message and
 * a retry rather than a console error.
 */
export function LicenseDialog({
  open,
  onOpenChange,
  initialKey,
  source,
  onContinue: offeredContinue,
  purchaseSource,
}: LicenseDialogProps) {
  const { t } = useTranslation('results');
  // What the purchase is for words the success card. The redirect lost the sheet's source,
  // so it is read back from where checkout left it; the manual path is told by its caller.
  // Only an export purchase has somewhere to continue to.
  const [purpose] = useState(() =>
    proPurposeOf(source === 'redirect' ? takeCheckoutSource() : purchaseSource)
  );
  const onContinue = purpose === 'export' ? offeredContinue : undefined;
  // A redirect URL can carry `?license_key=` with nothing after it — treat that
  // the same as "no key" (show the manual form) rather than activating an
  // empty string and paying for a network round-trip to learn what a regex
  // already knew.
  const activationKey = initialKey?.trim() ?? '';
  const hasActivationKey = activationKey.length > 0;
  const [state, setState] = useState<DialogState>(
    hasActivationKey ? { kind: 'activating' } : { kind: 'form' }
  );
  const [inputValue, setInputValue] = useState('');
  const [activatedKey, setActivatedKey] = useState('');
  // Starts where the old `!hasActivationKey` guard started, so nothing about the two
  // existing entry points changes. The escape below is the only thing that can turn it
  // on afterwards: a key that arrived in a redirect and was rejected for good is the one
  // case where the reader has to be able to type it themselves.
  const [showManualForm, setShowManualForm] = useState(!hasActivationKey);
  // Guards the automatic mount activation independently of runActivation's
  // identity: activateLicense() is treated as non-idempotent (a new device
  // instance per call, against a limit of 3 — see lib/export/license.ts for
  // why that is an inference rather than a documented guarantee), so this must
  // not re-fire just because a parent re-render gave onOpenChange a new closure.
  const activatedKeyRef = useRef<string | null>(null);
  // Synchronous, unlike the `isActivating` state Submit is disabled on: React
  // state updates land a tick late, and activateLicense() mints a device
  // instance per call against a cap of 3 with no deactivation route anywhere
  // in the product — a burnt slot from a double-fired call is unrecoverable.
  // Mirrors ResultsExportControls's isRunningRef guard on its own trigger.
  const isActivatingRef = useRef(false);

  const runActivation = useCallback(
    async (key: string): Promise<void> => {
      if (isActivatingRef.current) return;
      isActivatingRef.current = true;
      setState({ kind: 'activating' });
      setProChecking(true);

      try {
        const result = await activateLicense(key);

        if (result.ok) {
          storeLicense(key.trim(), result.instanceId, resolvePlan(result.productId));
          applyProNow();
          playProActivation();
          if (source === 'redirect') {
            analytics.purchaseSuccess();
          } else {
            analytics.licenseRestored();
          }
          // Not onOpenChange(false). This is the only moment in the product where a
          // reader has handed over money, and closing the dialog was the entire
          // confirmation they got — Layout.tsx:99-105 documents that being read as
          // another failure. The screen is terminal: activateLicense() mints a device
          // instance per call against a cap of 3, so nothing here may re-enter it.
          setActivatedKey(key.trim());
          setState({ kind: 'activated' });
          return;
        }

        analytics.licenseError(result.reason);
        setState({ kind: 'error', reason: result.reason });
      } finally {
        isActivatingRef.current = false;
        setProChecking(false);
        // Settled either way: a reload from here must not activate the key again (F4).
        clearPendingLicenseKey();
      }
    },
    [source]
  );

  useEffect(() => {
    if (!hasActivationKey) return;
    if (activatedKeyRef.current === activationKey) return;
    activatedKeyRef.current = activationKey;

    // activateLicense() is not idempotent — it mints a new device instance
    // every call, capped at 3 per key. If this device already holds this
    // exact key, re-clicking the receipt-email link must not spend another
    // activation: it would eventually lock the buyer out of their own phone.
    const stored = getStoredLicense();
    if (stored?.key === activationKey) {
      clearPendingLicenseKey();
      onOpenChange(false);
      return;
    }

    void runActivation(activationKey);
  }, [activationKey, hasActivationKey, onOpenChange, runActivation]);

  const handleSubmit = (): void => {
    if (!isLicenseKeyFormat(inputValue)) {
      setState({ kind: 'error', reason: 'format' });
      return;
    }
    void runActivation(inputValue);
  };

  const handleRetry = (): void => {
    if (hasActivationKey) {
      void runActivation(activationKey);
      return;
    }
    setState({ kind: 'form' });
  };

  const handleEnterManually = (): void => {
    setShowManualForm(true);
    setState({ kind: 'form' });
  };

  const handleDone = (): void => onOpenChange(false);

  const isActivating = state.kind === 'activating';
  // The states that draw their own DialogTitle: activation success, and the two
  // terminal verdicts routed through TerminalErrorBody / RevokedLicenseNotice.
  const hasOwnHeader =
    isActivating ||
    state.kind === 'activated' ||
    (state.kind === 'error' && isTerminalReason(state.reason));

  return (
    <ExportSheet open={open} onOpenChange={onOpenChange}>
      {/* Drawn only while no other state supplies a title. Activation success and
          the two terminal verdicts bring their own header, and stacking this one
          above them put two DialogTitles in one DialogContent — and, worse to read,
          left "Activate your export" standing over a screen that says the export is
          already unlocked. `text-start` overrides DialogHeader's `text-center
          sm:text-start`: below 640px this title was centred over a left-aligned
          body, on the viewport 85% of sessions use. */}
      {hasOwnHeader ? null : (
        <DialogHeader className="gap-1.5 text-start pe-8">
          <DialogTitle className="font-display text-[22px] leading-7 font-extrabold">
            {t('export.license.title')}
          </DialogTitle>
          <DialogDescription>
            {/* Stable purpose text, not state text: the role="status" region below
                announces "Turning on…" on state change. A redirect key that failed
                to check was still paid for, so it keeps the redirect wording. */}
            {hasActivationKey
              ? t('export.license.checkingBodyRedirect')
              : t('export.license.manualDescription')}
          </DialogDescription>
        </DialogHeader>
      )}

      {/* sr-only, not a visible line. "Unlocking…" is already on the footer button
          during the only state this ever has text in, so visibly it said the same
          thing twice — and in every other state the `min-h-5` reserved 20px of
          blank sheet plus the dialog grid's own 16px gap under the header. The
          announcement it exists for is unchanged. */}
      <div role="status" aria-live="polite" className="sr-only">
        {isActivating ? t('export.license.activating') : ''}
      </div>

      <LicenseBody
        state={state}
        purpose={purpose}
        source={source}
        activatedKey={activatedKey}
        showManualForm={showManualForm}
        inputValue={inputValue}
        onInputChange={setInputValue}
      />

      <DialogFooter className="flex-col gap-2 sm:flex-col sm:items-stretch">
        <LicenseFooterActions
          state={state}
          isActivating={isActivating}
          showManualForm={showManualForm}
          hasActivationKey={hasActivationKey}
          onContinue={onContinue}
          onDone={handleDone}
          onSubmit={handleSubmit}
          onRetry={handleRetry}
          onEnterManually={handleEnterManually}
        />
      </DialogFooter>
    </ExportSheet>
  );
}
