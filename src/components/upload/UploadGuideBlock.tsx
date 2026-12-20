import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { analytics } from '@/lib/analytics';
import { ExportSteps } from '@/components/guide/ExportSteps';
import { NewTabHint } from '@/components/NewTabHint';
import { ACCOUNTS_CENTER_URL, INSTAGRAM_APP_URL } from '@/config/export-steps';
import type { LinkType } from '@/lib/stats/constants';

/**
 * The guide, as a section of the upload document rather than a screen of its
 * own.
 *
 * It replaces GuideEntry, which was wizard step 1 — a full screen standing
 * between a reader and the drop zone. 647 of the 828 sessions that clicked the
 * guide's CTA and then uploaded did so within ten minutes: they already held
 * the file. A screen that teaches you how to obtain it has to let those people
 * through, and the only way it can is to stop being a screen.
 *
 * No view event of its own. guide_entry_view measured a screen being reached;
 * this block renders whether or not anybody scrolls to it, and on a 390px
 * viewport it starts below the fold. "It rendered" would be the wrong fact.
 *
 * Ordering on the page is deliberate and was ruled on: the affiliate block
 * stays above this one (operator, 2026-08-25).
 */
interface UploadGuideBlockProps {
  /** A link to Instagram or Meta was followed. It opens a new tab; this page stays. */
  onMetaLink?: () => void;
}

/**
 * Prerendered, so both device variants are in the markup and CSS shows one: the same condition
 * as `useIsTouchDevice`, and the hidden one is display:none. A hook would swap the links after
 * hydration and shift the desktop column above the fold.
 */
const TOUCH_ONLY = '[@media(hover:hover)]:hidden';
const POINTER_ONLY = '[@media(hover:none)]:hidden';

const PRIMARY_CLASS =
  'inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-3 whitespace-normal rounded-2xl bg-primary px-8 py-3 text-center text-sm font-bold text-primary-foreground shadow-xl transition-transform hover:scale-105 active:scale-95 sm:w-auto md:text-base';

const TEXT_CLASS =
  'inline-flex min-h-11 cursor-pointer items-center justify-center px-2 text-center text-xs font-semibold text-primary-strong underline underline-offset-2 hover:text-primary-strong/80';

export function UploadGuideBlock({ onMetaLink }: UploadGuideBlockProps = {}) {
  const { t } = useTranslation('wizard');

  // `linkClick` is trackEvent-class on purpose: a _blank click unloads
  // nothing, so there is no in-flight request for a navigation to cancel. It
  // inherits the pre-hydration bypass of GH#50 — a click before hydration
  // follows the href and fires no onClick — which is tolerable because this
  // count is a numerator, never a funnel denominator.
  //
  // The reader's effect first, the count second: a throw from the analytics
  // call would otherwise cost them the question, which is the half of this
  // handler they can see.
  const follow = (type: LinkType) => () => {
    onMetaLink?.();
    analytics.linkClick(type);
  };

  return (
    <section className="flex flex-col gap-6 border-t border-border pt-6">
      <div>
        {/* h2, not h1: UploadZone owns the page heading. */}
        <h2 className="font-display text-2xl font-bold leading-tight tracking-tight text-foreground md:text-3xl">
          {t('entry.title')}
        </h2>

        {/* Two keys, never a joined line — they stack on mobile and sit inline
            from `sm:` up, so the layout never has to break a combined sentence
            for languages that run longer. */}
        <p className="mt-3 flex flex-col gap-1 text-sm text-muted-foreground sm:flex-row sm:flex-wrap sm:gap-x-1.5">
          <span>{t('entry.timeCost.ours')}</span>
          <span>{t('entry.timeCost.theirs')}</span>
        </p>
      </div>

      {/* `both`: this page is prerendered before the device is known. */}
      <ExportSteps variant="both" />

      <div className="flex flex-col items-stretch gap-3 sm:items-start">
        <div className={`flex flex-col items-stretch gap-1 sm:items-start ${TOUCH_ONLY}`}>
          <a
            href={INSTAGRAM_APP_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={follow('instagram_app')}
            className={PRIMARY_CLASS}
          >
            {t('guide.openInstagram')}{' '}
            <ExternalLink size={20} className="shrink-0" aria-hidden="true" />
            <NewTabHint />
          </a>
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
        </div>

        <a
          href={ACCOUNTS_CENTER_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={follow('meta_accounts')}
          className={`${PRIMARY_CLASS} ${POINTER_ONLY}`}
        >
          {t('guide.openMeta')} <ExternalLink size={20} className="shrink-0" aria-hidden="true" />
          <NewTabHint />
        </a>

        {/* The two highest-CTR messages in search, kept as the CTA's own
            subtext. */}
        <div className="space-y-1 text-xs text-muted-foreground">
          <p>{t('entry.trust.noLogin')}</p>
          <p>{t('entry.trust.local')}</p>
        </div>
      </div>
    </section>
  );
}
