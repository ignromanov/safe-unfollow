import { useEffect, useRef } from 'react';
import { Camera, ExternalLink } from 'lucide-react';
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
import {
  ACCOUNTS_CENTER_URL,
  INSTAGRAM_APP_URL,
  exportStepNumber,
  type ExportStepKey,
} from '@/config/export-steps';
import type { GuideSource } from '@/hooks/useGuideDialog';
import { analytics } from '@/lib/analytics';
import type { LinkType } from '@/lib/stats/constants';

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

const PRIMARY_CLASS =
  'inline-flex min-h-12 w-full cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-2xl bg-primary px-6 py-3 text-center text-sm font-bold text-primary-foreground shadow-lg transition-all active:scale-95';

const TEXT_CLASS =
  'inline-flex min-h-11 cursor-pointer touch-manipulation items-center justify-center gap-1 px-2 text-center text-xs font-semibold text-primary-strong underline underline-offset-2 hover:text-primary-strong/80';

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
  const { t } = useTranslation('wizard');

  // Once per opening, on the closed -> open edge. Starts false, not at `open`: this component is
  // lazy and its first render is already an opening.
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      analytics.guideOpen(source, step ? exportStepNumber(step) : undefined);
    }
    wasOpenRef.current = open;
  }, [open, source, step]);

  // The reader's effect first, the count second: a throw from analytics must not cost them the
  // question that waits under this dialog.
  const follow = (type: LinkType) => () => {
    onMetaLink();
    analytics.linkClick(type);
  };

  const primary: { href: string; label: string; type: LinkType } = isTouch
    ? { href: INSTAGRAM_APP_URL, label: t('guide.openInstagram'), type: 'instagram_app' }
    : { href: ACCOUNTS_CENTER_URL, label: t('guide.openMeta'), type: 'meta_accounts' };

  return (
    <Dialog open={open} onOpenChange={next => !next && onClose()}>
      <DialogContent
        // Radix would focus the step list, the first focusable thing here, and draw its ring into
        // the reader's screenshot.
        onOpenAutoFocus={event => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
        // svh, not vh: iOS resolves vh to the viewport with its bars hidden, and the button at the
        // bottom would sit under them.
        className="flex h-svh max-w-full flex-col gap-0 overflow-hidden rounded-none border-0 p-0 shadow-2xl outline-none sm:h-auto sm:max-h-[90svh] sm:max-w-lg sm:rounded-3xl sm:border"
      >
        <DialogHeader className="gap-1 px-4 pb-1 pt-3 pe-12 text-start">
          <DialogTitle className="font-display text-xl font-bold">{t('guide.title')}</DialogTitle>
          <DialogDescription>{t('guide.lead')}</DialogDescription>
        </DialogHeader>

        {/* tabIndex: on a small screen this scrolls and holds nothing focusable, and Safari and
            Firefox do not focus a scroll container on their own. */}
        <div
          tabIndex={0}
          role="group"
          aria-label={t('guide.title')}
          className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 py-1 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <ExportSteps variant={isTouch ? 'app' : 'web'} current={step} />
          {isTouch && (
            <p className="flex gap-2 rounded-xl bg-muted px-3 py-2 text-xs leading-snug text-foreground">
              <Camera size={16} className="shrink-0" aria-hidden="true" />
              <span>{t('guide.screenshot')}</span>
            </p>
          )}
          <p className="text-xs leading-snug text-muted-foreground">{t('guide.privacy')}</p>
        </div>

        <div className="flex shrink-0 flex-col border-t border-border px-4 pb-1 pt-2">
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
            <button type="button" onClick={onRequested} className={TEXT_CLASS}>
              {t('guide.alreadyRequested')}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
