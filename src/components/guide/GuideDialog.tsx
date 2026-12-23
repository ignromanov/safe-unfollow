import { useEffect, useRef } from 'react';
import { Camera, ExternalLink, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { ExportSteps } from '@/components/guide/ExportSteps';
import { NewTabHint } from '@/components/NewTabHint';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { RTL_LANGUAGES } from '@/config/languages';
import {
  ACCOUNTS_CENTER_URL,
  INSTAGRAM_APP_URL,
  exportStepNumber,
  type ExportStepKey,
} from '@/config/export-steps';
import type { GuideSource } from '@/hooks/useGuideDialog';
import { analytics } from '@/lib/analytics';
import type { LinkType } from '@/lib/stats/constants';
import { guideTelemetry, type GuideCloseVia } from '@/lib/stats/guide-events';

export interface GuideDialogProps {
  open: boolean;
  /** The step the URL asks for, or null for the guide as a whole. */
  step: ExportStepKey | null;
  source: GuideSource;
  /** From the page, which knows it before this lazy chunk mounts: a phone never sees the other screen. */
  isTouch: boolean;
  /** Any link to Instagram or Meta was followed. The link opens a new tab; this page stays. */
  onMetaLink: () => void;
  /** "I already requested the file". */
  onRequested: () => void;
  onClose: () => void;
}

type MetaLinkType = Extract<LinkType, GuideCloseVia>;

const PRIMARY_CLASS =
  'inline-flex min-h-12 w-full cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-2xl bg-primary px-6 py-3 text-center text-sm font-bold text-primary-foreground shadow-lg transition-transform active:scale-95';

const TEXT_CLASS =
  'inline-flex min-h-11 cursor-pointer touch-manipulation items-center justify-center gap-1 px-2 text-center text-xs font-semibold text-primary-strong underline underline-offset-2 hover:text-primary-strong/80';

/**
 * Below `sm` a bottom panel as tall as its content (the geometry of `ExportSheet`), from `sm` the
 * centred popup. svh, not vh: iOS resolves vh to the viewport with its bars hidden, and the button
 * at the bottom would sit under them.
 */
const CONTENT_CLASS =
  'flex max-h-svh flex-col gap-0 overflow-hidden p-0 shadow-2xl outline-none max-sm:top-auto max-sm:bottom-0 max-sm:max-w-none max-sm:translate-y-0 max-sm:rounded-t-3xl max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0 max-sm:duration-300 max-sm:ease-out max-sm:data-[state=open]:slide-in-from-bottom max-sm:data-[state=closed]:slide-out-to-bottom max-sm:data-[state=open]:zoom-in-100 max-sm:data-[state=closed]:zoom-out-100 sm:max-h-[90svh] sm:max-w-lg sm:rounded-3xl';

/**
 * The whole export on one screen. The reader leaves for Instagram, where this page is out of
 * sight, so everything has to be readable at once and fit in one screenshot.
 */
export function GuideDialog({
  open,
  step,
  source,
  isTouch,
  onMetaLink,
  onRequested,
  onClose,
}: GuideDialogProps) {
  const { t, i18n } = useTranslation('wizard');
  // The portal sits outside the page's `dir`, so the panel sets its own.
  const dir = (RTL_LANGUAGES as readonly string[]).includes(i18n.language) ? 'rtl' : 'ltr';

  // The opening on screen, null while closed. Starts null, not at `open`: this component is lazy
  // and its first render is already an opening. The source is kept because the hook reports 'url'
  // again by the render in which the guide is closed.
  const openingRef = useRef<{ source: GuideSource; at: number } | null>(null);
  // Set by the controls, sent on the open -> closed edge: Back closes the guide through the
  // address and runs no handler here, so an unmarked closing is a Back.
  const closeViaRef = useRef<GuideCloseVia | null>(null);
  useEffect(() => {
    const opening = openingRef.current;
    if (open && !opening) {
      openingRef.current = { source, at: performance.now() };
      closeViaRef.current = null;
      analytics.guideOpen(source, step ? exportStepNumber(step) : undefined);
    } else if (!open && opening) {
      openingRef.current = null;
      guideTelemetry.close(
        opening.source,
        closeViaRef.current ?? 'back',
        performance.now() - opening.at
      );
    }
  }, [open, source, step]);

  // The first control wins: the guide stays on screen until the address changes, and a second tap
  // in that window did not close it.
  const markClose = (via: GuideCloseVia) => {
    closeViaRef.current ??= via;
  };

  // The reader's effect first, the count second: a throw from analytics must not cost them the
  // question that waits under this dialog.
  const follow = (type: MetaLinkType) => () => {
    markClose(type);
    onMetaLink();
    analytics.linkClick(type);
  };

  const primary: { href: string; label: string; type: MetaLinkType } = isTouch
    ? { href: INSTAGRAM_APP_URL, label: t('guide.openInstagram'), type: 'instagram_app' }
    : { href: ACCOUNTS_CENTER_URL, label: t('guide.openMeta'), type: 'meta_accounts' };

  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (next) return;
        markClose('dismiss');
        onClose();
      }}
    >
      <DialogContent
        dir={dir}
        // Radix would focus the step list, the first focusable thing here, and draw its ring into
        // the reader's screenshot.
        onOpenAutoFocus={event => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
        overlayClassName="max-sm:duration-300 max-sm:ease-out"
        className={CONTENT_CLASS}
      >
        <DialogHeader className="gap-1 px-4 pb-1 pt-3.5 pe-12 text-start sm:px-6 sm:pt-5">
          <DialogTitle className="font-display text-xl font-bold">{t('guide.title')}</DialogTitle>
          <DialogDescription className="text-[13px]">{t('guide.lead')}</DialogDescription>
        </DialogHeader>

        {/* tabIndex: on a small screen this scrolls and holds nothing focusable, and Safari and
            Firefox do not focus a scroll container on their own. */}
        <div
          tabIndex={0}
          role="group"
          aria-label={t('guide.title')}
          className="scroll-shadow-y flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain px-4 pt-3 pb-1.5 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-6"
        >
          <ExportSteps variant={isTouch ? 'app' : 'web'} current={step} pip />
          <p className="flex gap-2 text-xs leading-snug text-muted-foreground">
            <ShieldCheck size={16} className="shrink-0 text-success" aria-hidden="true" />
            <span>{t('guide.privacy')}</span>
          </p>
        </div>

        <div className="flex shrink-0 flex-col border-t border-border px-4 pt-2.5 pb-[calc(0.25rem+env(safe-area-inset-bottom))] sm:px-6">
          {isTouch && (
            <p className="mb-2 flex items-center justify-center gap-2 text-balance text-center text-[13px] font-semibold leading-tight">
              <Camera size={18} className="shrink-0" aria-hidden="true" />
              <span>{t('guide.screenshot')}</span>
            </p>
          )}
          <a
            href={primary.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={follow(primary.type)}
            className={PRIMARY_CLASS}
          >
            {primary.label}
            <ExternalLink size={18} className="shrink-0" aria-hidden="true" />
            <NewTabHint />
          </a>
          <div className="flex flex-wrap justify-center gap-x-2">
            {isTouch && (
              <a
                href={ACCOUNTS_CENTER_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={follow('meta_accounts')}
                className={TEXT_CLASS}
              >
                {t('guide.openInBrowser')}
                <NewTabHint />
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                markClose('requested');
                onRequested();
              }}
              className={TEXT_CLASS}
            >
              {t('guide.alreadyRequested')}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
