import { Check, CircleAlert, ClipboardPaste, Loader2, Copy } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { RevokedLicenseNotice, SupportMailtoLink } from '@/components/export/RevokedLicenseNotice';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { LicenseFailureReason } from '@/lib/export/license';
import type { ProPlan } from '@/lib/export/pro-plans';
import type { ProPurpose } from '@/lib/pro/pro-purpose';
import { SUPPORT_EMAIL } from '@/lib/export/support-email';
import { getCustomerPortalUrl } from '@/lib/export/unlock';
import { cn } from '@/lib/utils';
import { NewTabHint } from '@/components/NewTabHint';

/*
 * The bodies of the key dialog, drawn from the design system's ProKeyDialog
 * (entering a key and its failures) and ProCheckout steps 3 and 4 (turning Pro on,
 * Pro is on). Split out of LicenseDialog.tsx, which keeps the state machine.
 * The Pro mark is the `pro-mark` utility inline rather than ProMark: importing it
 * here would split it into a chunk shared with ProFlows, and every shared chunk
 * lengthens the preload lists the entry chunk carries (`perf:budget`).
 */

/** Enough of the key to tell it apart from another in the inbox, and no more. */
function maskKey(key: string): string {
  return `${'•'.repeat(8)}${key.slice(-4)}`;
}

const PLAN_KEY = {
  month: 'export.license.planMonth',
  year: 'export.license.planYear',
  lifetime: 'export.license.planLifetime',
} as const satisfies Record<ProPlan, string>;

const SUCCESS_BODY_KEY = {
  export: 'export.license.successBody.export',
  cleanup: 'export.license.successBody.cleanup',
  ads: 'export.license.successBody.ads',
  general: 'export.license.successBody.general',
} as const satisfies Record<ProPurpose, string>;

type ProItem = 'itemExport' | 'itemCleanup' | 'itemAds';

/** What the purchase was for is listed first; the rest keep the usual order. */
const ITEM_ORDER = {
  export: ['itemExport', 'itemCleanup', 'itemAds'],
  cleanup: ['itemCleanup', 'itemExport', 'itemAds'],
  ads: ['itemAds', 'itemExport', 'itemCleanup'],
  general: ['itemExport', 'itemCleanup', 'itemAds'],
} as const satisfies Record<ProPurpose, readonly ProItem[]>;

/** ProCheckout step 3: an outline spark tile, what is happening, and a checklist. */
export function ActivatingBody({ source }: { source: 'redirect' | 'manual' }) {
  const { t } = useTranslation('results');

  return (
    <>
      <DialogHeader className="gap-1.5 pe-8 text-start">
        <span className="mb-1.5 grid size-12 place-items-center rounded-2xl bg-muted">
          <span aria-hidden="true" className="pro-mark size-6" />
        </span>
        <DialogTitle className="font-display text-xl leading-7 font-extrabold">
          {t('export.license.checkingTitle')}
        </DialogTitle>
        <DialogDescription>
          {t(
            source === 'redirect'
              ? 'export.license.checkingBodyRedirect'
              : 'export.license.checkingBodyManual'
          )}
        </DialogDescription>
      </DialogHeader>
      <ol className="flex flex-col gap-2 text-sm">
        <li className="flex min-h-6 items-center gap-3 font-medium">
          <span className="animate-spin motion-reduce:animate-none">
            <Loader2 className="size-4.5 text-pro-fg" aria-hidden="true" />
          </span>
          {t('export.license.stepKey')}
        </li>
        <li className="flex min-h-6 items-center gap-3 text-muted-foreground">
          <span
            aria-hidden="true"
            className="mx-px size-4 shrink-0 rounded-full border-2 border-muted-foreground/50"
          />
          {t('export.license.stepAds')}
        </li>
      </ol>
    </>
  );
}

/** The localized title with its one gradient word ("Pro is on"), when it can be found. */
function OnTitle() {
  const { t } = useTranslation('results');
  const title = t('export.license.successTitle');
  const word = t('export.license.successTitleWord');
  const at = word ? title.lastIndexOf(word) : -1;
  if (at < 0) return <>{title}</>;
  return (
    <>
      {title.slice(0, at)}
      <span className="text-gradient">{word}</span>
      {title.slice(at + word.length)}
    </>
  );
}

/** ProCheckout step 4: the filled spark pops once; what is open now; the key, masked. */
export function ActivatedBody({
  activatedKey,
  plan,
  purpose,
}: {
  activatedKey: string;
  plan: ProPlan;
  purpose: ProPurpose;
}) {
  const { t } = useTranslation('results');
  const [copied, setCopied] = useState(false);

  // The clipboard only, never the share sheet: the key opens the buyer's email,
  // name and phone through Dodo's `activate`, so it is a credential, and a share
  // target is a third party (velum-cdpo, 2026-11-30).
  const handleCopyKey = async (): Promise<void> => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(activatedKey);
        setCopied(true);
      }
    } catch {
      // Clipboard permission denied: the key is still in the purchase email.
    }
  };

  return (
    <div role="status" className="flex flex-col gap-4">
      <DialogHeader className="gap-1.5 pe-8 text-start">
        <span className="pro-pop-ring mb-1.5 grid size-12 place-items-center rounded-2xl bg-pro-bg">
          <span aria-hidden="true" className="pro-mark pro-mark-filled pro-pop size-6" />
        </span>
        <DialogTitle className="font-display text-2xl leading-[1.25] font-extrabold">
          <OnTitle />
        </DialogTitle>
        <p className="text-sm leading-5 text-muted-foreground">
          {t('export.license.planMeta', { plan: t(PLAN_KEY[plan]) })}
        </p>
        <DialogDescription>{t(SUCCESS_BODY_KEY[purpose])}</DialogDescription>
      </DialogHeader>
      <ul className="flex flex-col gap-2 text-sm">
        {ITEM_ORDER[purpose].map(item => (
          <li key={item} className="flex items-start gap-3">
            <span aria-hidden="true" className="pro-mark pro-mark-filled mt-0.5 size-4" />
            <span>{t(`export.license.${item}`)}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs leading-snug text-muted-foreground">
        {t('export.license.successMeta')}
      </p>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-muted-foreground">
            {t('export.license.keyLabel')}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-11 gap-1.5 px-2 text-xs"
            onClick={() => void handleCopyKey()}
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copied ? t('export.license.keyCopied') : t('export.license.saveKey')}
          </Button>
        </div>
        <span
          dir="ltr"
          className="rounded-2xl border border-border bg-card px-4 py-3 font-mono text-sm break-all"
        >
          {maskKey(activatedKey)}
        </span>
        <span className="text-xs leading-snug text-muted-foreground">
          {t('export.license.keyNote')}
        </span>
      </div>
    </div>
  );
}

/**
 * ProKeyDialog's two dead ends. A browser limit is a muted tile (the purchase is
 * fine); disabled or refunded is RevokedLicenseNotice's destructive tile. Both end
 * in a person, never a second purchase; the actions are in the footer.
 */
export function TerminalErrorBody({ reason }: { reason: LicenseFailureReason | 'format' }) {
  const { t } = useTranslation('results');

  if (reason !== 'limit_reached') return <RevokedLicenseNotice />;

  return (
    <div role="alert" className="flex flex-col gap-3 rounded-2xl bg-muted p-4">
      <DialogHeader className="text-start pe-8">
        <DialogTitle className="flex items-center gap-2">
          <CircleAlert className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          {t('export.license.blockedTitle')}
        </DialogTitle>
        <DialogDescription>{t('export.license.blockedBody')}</DialogDescription>
      </DialogHeader>
      <p className="text-sm leading-normal text-muted-foreground">
        {t('export.license.blockedAction', { email: SUPPORT_EMAIL })}
      </p>
    </div>
  );
}

export interface ManualKeyInputProps {
  value: string;
  onChange: (value: string) => void;
  /** The key itself was rejected (format, not found): the field is marked invalid. */
  invalid: boolean;
}

/** ProKeyDialog's form: a labelled 48px monospace field, Paste, and where the key is. */
export function ManualKeyInput({ value, onChange, invalid }: ManualKeyInputProps) {
  const { t } = useTranslation('results');
  const id = useId();
  const canPaste =
    typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function';

  const handlePaste = async (): Promise<void> => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) onChange(text.trim());
    } catch {
      // Clipboard read permission denied — user can paste into the input directly
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-xs font-semibold text-muted-foreground">
        {t('export.license.keyInputLabel')}
      </label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          dir="ltr"
          value={value}
          onChange={event => onChange(event.target.value)}
          placeholder={t('export.license.placeholder')}
          aria-invalid={invalid || undefined}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className={cn(
            'h-12 font-mono',
            invalid && 'border-[1.5px] border-destructive-text aria-invalid:border-destructive-text'
          )}
        />
        {canPaste ? (
          <Button
            type="button"
            variant="outline"
            className="h-12 shrink-0 gap-1.5 rounded-2xl"
            onClick={() => void handlePaste()}
          >
            <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
            {t('export.license.paste')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Below the primary action: where the key is, and that an earlier purchase works. */
export function KeyFormFooterNotes() {
  const { t } = useTranslation('results');
  const portalUrl = getCustomerPortalUrl();

  return (
    <>
      {portalUrl ? (
        <a
          href={portalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center self-center px-1 text-sm font-medium text-primary-strong hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {t('export.license.cantFindKey')}
          <NewTabHint />
        </a>
      ) : null}
      <p className="text-center text-xs leading-snug text-muted-foreground">
        {t('export.license.earlierNote')}
      </p>
    </>
  );
}

/** ProKeyDialog, browser limit: open the purchase page first, a person second. */
export function PortalButton() {
  const { t } = useTranslation('results');
  const portalUrl = getCustomerPortalUrl();
  if (!portalUrl) return null;

  return (
    <a
      href={portalUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-13 items-center justify-center rounded-2xl bg-primary px-6 font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {t('export.license.openPortal')}
      <NewTabHint />
    </a>
  );
}

/**
 * The footer of the two dead ends (ProKeyDialog): a browser limit opens the
 * purchase page first and offers a person second; a disabled key offers only a
 * person. Never a second purchase.
 */
export function TerminalActions({ limit }: { limit: boolean }) {
  if (limit && getCustomerPortalUrl()) {
    return (
      <>
        <PortalButton />
        <SupportMailtoLink secondary />
      </>
    );
  }
  return <SupportMailtoLink />;
}
