import { useTranslation } from 'react-i18next';
import { ExternalLink, Upload } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { PrefixedLink } from '@/components/PrefixedLink';
import { DateRangeCard } from '@/components/guide/DateRangeCard';
import { ExportPath } from '@/components/guide/ExportPath';
import {
  ACCOUNTS_CENTER_URL,
  EXPORT_STEPS,
  INSTAGRAM_APP_URL,
  type ExportStepKey,
} from '@/config/export-steps';
import { analytics } from '@/lib/analytics';
import { cn } from '@/lib/utils';
import { SOFTWARE_ID, WEBSITE_ID } from '@/config/entity';
import { renderInlineTag } from '@/lib/i18n-tag';
import { NewTabHint } from '@/components/NewTabHint';

/** The guide's four steps, then the hand-off to /upload, which happens here and not at Meta. */
const STEPS: ReadonlyArray<ExportStepKey | 'upload'> = [...EXPORT_STEPS, 'upload'];

/**
 * The home page is prerendered, so both device variants of step 1 are in the markup and CSS shows
 * one: the same condition as `useIsTouchDevice`, and the hidden one is display:none.
 */
const TOUCH_ONLY = '[@media(hover:hover)]:hidden';
const POINTER_ONLY = '[@media(hover:none)]:hidden';

const BUTTON_CLASS =
  'inline-flex items-center justify-center gap-3 px-8 py-4 bg-primary text-primary-foreground rounded-2xl font-bold shadow-xl hover:scale-105 active:scale-95 transition-transform text-sm md:text-base cursor-pointer';

const TEXT_LINK_CLASS =
  'inline-flex min-h-11 cursor-pointer items-center px-2 text-sm font-semibold text-primary-strong underline underline-offset-2 hover:text-primary-strong/80';

/**
 * The line between tiles, one stretch per step, from under its tile to the next one. The last
 * stretch runs into the brand colour of the logo it ends on.
 */
const LINE =
  'before:absolute before:start-6 md:before:start-8 before:top-12 md:before:top-16 before:-bottom-16 md:before:-bottom-24 before:w-0.5 before:bg-border';
const LAST_LINE = 'before:bg-linear-to-b before:from-border before:to-brand-mid';

/**
 * Step 1: the path panel of the guide, then the link for the device. `linkClick` records no
 * surface: `url_path` is what tells these links from the ones on /upload.
 */
function OpenExport() {
  const { t } = useTranslation('wizard');

  return (
    <>
      <ExportPath className="max-w-xl md:text-base" />
      <div className={cn('mt-6 flex flex-col items-start gap-2', TOUCH_ONLY)}>
        <a
          href={INSTAGRAM_APP_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => analytics.linkClick('instagram_app')}
          className={BUTTON_CLASS}
        >
          {t('guide.openInstagram')}
          <ExternalLink size={20} aria-hidden="true" className="shrink-0" />
          <NewTabHint />
        </a>
        <a
          href={ACCOUNTS_CENTER_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => analytics.linkClick('meta_accounts')}
          className={TEXT_LINK_CLASS}
        >
          {t('guide.openInBrowser')}
          <NewTabHint />
        </a>
      </div>
      <a
        href={ACCOUNTS_CENTER_URL}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => analytics.linkClick('meta_accounts')}
        className={cn('mt-6', BUTTON_CLASS, POINTER_ONLY)}
      >
        {t('guide.openMeta')}
        <ExternalLink size={20} aria-hidden="true" className="shrink-0" />
        <NewTabHint />
      </a>
    </>
  );
}

/** Step 3: the one setting, drawn as the guide draws it, with the guide's line under it. */
function DateRange() {
  const { t } = useTranslation('wizard');

  return (
    <div className="max-w-xl">
      <DateRangeCard />
      <p className="mt-2 text-sm md:text-base font-medium text-foreground">
        {t('guide.dateRange.rest')}
      </p>
    </div>
  );
}

export function HowToSection() {
  const { t } = useTranslation(['howto', 'wizard']);

  // 'as any' for the dynamic keys
  const steps = STEPS.map((key, i) => ({
    key,
    id: i + 1,
    title: t(`steps.${i + 1}.title` as any),
    description: t(`steps.${i + 1}.description` as any),
  }));

  // Generate Schema.org HowTo structured data (safe: uses our own translation strings)
  const howToSchema = {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: t('schema.name'),
    // Joined to OrganizationSchema's nodes by id, so this block is part of the page's graph.
    // No `publisher`: the WebSite node already names it, and this file ships in the entry chunk.
    isPartOf: { '@id': WEBSITE_ID },
    about: { '@id': SOFTWARE_ID },
    description: t('schema.description'),
    totalTime: 'PT5M',
    estimatedCost: {
      '@type': 'MonetaryAmount',
      currency: 'USD',
      value: '0',
    },
    supply: [{ '@type': 'HowToSupply', name: t('schema.supplies.account') }],
    tool: [{ '@type': 'HowToTool', name: t('schema.tool') }],
    step: steps.map(step => ({
      '@type': 'HowToStep',
      position: step.id,
      name: step.title,
      text: step.description,
      // No `image`: HowTo rich results are gone (Google, Aug-Sep 2023), and a step picture here
      // once became the page's search thumbnail.
    })),
  };

  return (
    <>
      {/* Schema.org HowTo structured data - safe: uses our own translation strings */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(howToSchema),
        }}
      />
      <section id="how-it-works" className="py-24 md:py-40 border-t border-border">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-3xl md:text-6xl font-display font-extrabold mb-8 text-center tracking-tight">
            {renderInlineTag(t('title'), 'gradient', text => (
              <span className="text-primary-strong">{text}</span>
            ))}
          </h2>
          <p className="text-muted-foreground text-center mb-20 md:mb-32 max-w-2xl mx-auto text-base md:text-xl font-medium leading-relaxed">
            {t('subtitle')}
          </p>

          <ol className="space-y-16 md:space-y-24">
            {/* The rows are content, not navigation. The only links among them are the two actions a
                reader can take from here: ask Instagram for the file, and hand the file over. */}
            {steps.map(step => (
              <li
                key={step.id}
                className={cn(
                  'relative ps-16 md:ps-24',
                  step.key !== 'upload' && LINE,
                  step.key === 'startExport' && LAST_LINE
                )}
              >
                {step.key === 'upload' ? (
                  // The track ends on the logo, as the guide's does; the heading beside it says the step.
                  <span aria-hidden="true" className="absolute start-0 top-0 z-10 flex">
                    <Logo size={48} className="md:size-16" />
                  </span>
                ) : (
                  <div className="absolute start-0 top-0 w-12 h-12 md:w-16 md:h-16 rounded-2xl md:rounded-3xl bg-card border-2 border-primary flex items-center justify-center font-black text-lg md:text-2xl text-primary-strong z-10">
                    {step.id}
                  </div>
                )}
                <div className="space-y-4">
                  <h3 className="text-2xl md:text-3xl font-display font-bold text-foreground">
                    {step.title}
                  </h3>
                  {/* Step 1's text stays in the JSON-LD; on the page the panel says it. */}
                  {step.key === 'openExport' ? (
                    <OpenExport />
                  ) : (
                    <p className="text-muted-foreground leading-relaxed font-medium text-base md:text-lg">
                      {step.description}
                    </p>
                  )}
                  {step.key === 'dateRange' && <DateRange />}
                  {step.key === 'upload' && (
                    <PrefixedLink to="/upload" className={cn('mt-6', BUTTON_CLASS)}>
                      <Upload size={20} aria-hidden="true" />
                      {t('uploadButton')}
                    </PrefixedLink>
                  )}
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-24 md:mt-40 p-10 md:p-16 rounded-4xl bg-primary text-primary-foreground flex flex-col md:flex-row items-center justify-between gap-10 shadow-2xl shadow-primary/30">
            <div className="text-center md:text-start space-y-4">
              <h3 className="text-3xl md:text-5xl font-display font-extrabold">{t('cta.title')}</h3>
              <p className="opacity-90 font-bold text-base md:text-xl leading-relaxed">
                {t('cta.subtitle')}
              </p>
            </div>
            {/* A literal colour on a literal surface. `bg-white` does not follow the
                theme, so a themed foreground on it cannot: `text-primary-strong`
                resolves to the dark theme's lighter value and measures 2.73:1 on
                white. Guarded by a11y/primary-text-contrast.test.ts, which reads
                this literal out of the source and measures it. */}
            <PrefixedLink
              to="/upload?guide=1"
              className="cursor-pointer w-full md:w-auto px-10 py-5 bg-white text-[oklch(0.53_0.18_264)] font-bold rounded-2xl hover:scale-105 active:scale-95 transition-transform flex items-center justify-center gap-3 text-lg shadow-xl"
            >
              {t('cta.button')}
            </PrefixedLink>
          </div>
        </div>
      </section>
    </>
  );
}
