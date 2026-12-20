import { useTranslation } from 'react-i18next';
import { ExternalLink, Play, Upload } from 'lucide-react';
import { PrefixedLink } from '@/components/PrefixedLink';
import { DateRangeCard } from '@/components/guide/DateRangeCard';
import { ACCOUNTS_CENTER_URL, EXPORT_STEPS, type ExportStepKey } from '@/config/export-steps';
import { analytics } from '@/lib/analytics';
import { SOFTWARE_ID, WEBSITE_ID } from '@/config/entity';
import { renderInlineTag } from '@/lib/i18n-tag';
import { NewTabHint } from '@/components/NewTabHint';

/** The guide's four steps, then the hand-off to /upload, which happens here and not at Meta. */
const STEPS: ReadonlyArray<ExportStepKey | 'upload'> = [...EXPORT_STEPS, 'upload'];

export function HowToSection() {
  // `wizard` for the button of step 1 and the date card: the guide shows the same two.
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

          <ol className="space-y-16 md:space-y-24 relative before:absolute before:start-6 md:before:start-8 before:top-4 before:bottom-4 before:w-0.5 before:bg-border">
            {/* The rows are content, not navigation. The only links among them are the two actions a
                reader can take from here: ask Instagram for the file, and hand the file over. */}
            {steps.map(step => (
              <li key={step.id} className="relative ps-16 md:ps-24">
                <div className="absolute start-0 top-0 w-12 h-12 md:w-16 md:h-16 rounded-2xl md:rounded-3xl bg-card border-2 border-primary flex items-center justify-center font-black text-lg md:text-2xl text-primary-strong z-10">
                  {step.id}
                </div>
                <div className="space-y-4">
                  <h3 className="text-2xl md:text-3xl font-display font-bold flex items-center flex-wrap gap-3 text-foreground">
                    {step.title}
                    {step.key === 'dateRange' && (
                      <span className="text-xs bg-amber-400 text-black px-3 py-1 rounded-full font-black uppercase tracking-widest shadow-sm">
                        {t('important')}
                      </span>
                    )}
                  </h3>
                  <p className="text-muted-foreground leading-relaxed font-medium text-base md:text-lg">
                    {step.description}
                  </p>
                  {step.key === 'dateRange' && (
                    <div className="max-w-xl">
                      <DateRangeCard />
                    </div>
                  )}
                  {/* `linkClick` records no surface: `url_path` is what tells this link from the
                      ones on /upload. */}
                  {step.key === 'openExport' && (
                    <a
                      href={ACCOUNTS_CENTER_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => analytics.linkClick('meta_accounts')}
                      className="mt-6 inline-flex items-center justify-center gap-3 px-8 py-4 bg-primary text-primary-foreground rounded-2xl font-bold shadow-xl hover:scale-105 active:scale-95 transition-all text-sm md:text-base cursor-pointer"
                    >
                      {t('wizard:guide.openMeta')}
                      <ExternalLink size={20} aria-hidden="true" className="shrink-0" />
                      <NewTabHint />
                    </a>
                  )}
                  {step.key === 'upload' && (
                    <PrefixedLink
                      to="/upload"
                      className="mt-6 inline-flex items-center justify-center gap-3 px-8 py-4 bg-primary text-primary-foreground rounded-2xl font-bold shadow-xl hover:scale-105 active:scale-95 transition-all text-sm md:text-base cursor-pointer"
                    >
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
              className="cursor-pointer w-full md:w-auto px-10 py-5 bg-white text-[oklch(0.53_0.18_264)] font-bold rounded-2xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-3 text-lg shadow-xl"
            >
              {t('cta.button')} <Play size={22} fill="currentColor" aria-hidden="true" />
            </PrefixedLink>
          </div>
        </div>
      </section>
    </>
  );
}
