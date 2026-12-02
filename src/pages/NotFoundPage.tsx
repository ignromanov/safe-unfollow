import { Search, Home, ChevronRight } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { analytics } from '@/lib/analytics';
import { useLanguagePrefix } from '@/hooks/useLanguagePrefix';

/**
 * NotFoundPage - 404 page for unknown routes
 *
 * Shows when user navigates to non-existent route.
 * Uses <a href> instead of <button onClick> to work before React hydration
 * (important for the static 404.html fallback, `not_found_handling` in wrangler.jsonc).
 */
export function Component() {
  const { t } = useTranslation('common');
  const prefix = useLanguagePrefix();

  // Track 404 page views
  useEffect(() => {
    analytics.pageView();
  }, []);

  return (
    <div className="min-h-[calc(100dvh-200px)] flex items-center justify-center p-4">
      <div className="max-w-2xl w-full">
        <div className="rounded-4xl border border-border bg-card p-8 md:p-12 text-center shadow-sm">
          {/* Icon */}
          <div className="mb-6 text-muted-foreground flex justify-center">
            <Search size={64} strokeWidth={1.5} aria-hidden="true" />
          </div>

          {/* Title */}
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground mb-4">404</h1>

          <h2 className="text-lg md:text-xl font-display font-semibold text-foreground/80 mb-3">
            {t('notFound.title')}
          </h2>

          {/* Message */}
          <p className="mb-8 text-base font-medium leading-relaxed text-muted-foreground max-w-md mx-auto">
            {t('notFound.message')}
          </p>

          {/* Action - using <a> for pre-hydration functionality */}
          <a
            href={`${prefix}/`}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-primary px-8 py-4 text-base font-bold text-primary-foreground transition-all hover:bg-primary/90 hover:shadow-lg active:scale-95"
          >
            <Home size={20} aria-hidden="true" />
            {t('notFound.goHome')}
          </a>
        </div>

        {/* Helpful links - using <a> for pre-hydration functionality */}
        <div className="mt-8 rounded-3xl border border-border bg-card p-6">
          <h3 className="mb-4 text-xs font-black uppercase tracking-widest text-foreground">
            {t('notFound.helpfulLinks')}
          </h3>
          <ul className="space-y-1 text-sm font-medium text-muted-foreground">
            <li>
              <a
                href={`${prefix}/upload?guide=1`}
                className="inline-flex min-h-11 items-center gap-1.5 hover:text-primary-strong transition-colors"
              >
                <ChevronRight size={14} aria-hidden="true" className="rtl:rotate-180" />
                {t('notFound.howToGet')}
              </a>
            </li>
            <li>
              <a
                href={`${prefix}/upload`}
                className="inline-flex min-h-11 items-center gap-1.5 hover:text-primary-strong transition-colors"
              >
                <ChevronRight size={14} aria-hidden="true" className="rtl:rotate-180" />
                {t('notFound.uploadData')}
              </a>
            </li>
            <li>
              <a
                href={`${prefix}/sample`}
                className="inline-flex min-h-11 items-center gap-1.5 hover:text-primary-strong transition-colors"
              >
                <ChevronRight size={14} aria-hidden="true" className="rtl:rotate-180" />
                {t('notFound.trySample')}
              </a>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}

export default Component;
