import { AlertTriangle } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { RETURNS_BACK } from '@/lib/guide-return';
import { trackIncompleteExport } from '@/lib/stats/incomplete-export-events';
import { cn } from '@/lib/utils';

import { PrefixedLink } from './PrefixedLink';

const ACTION_CLASS =
  'flex min-h-12 flex-1 cursor-pointer touch-manipulation items-center justify-center rounded-2xl px-6 py-3 text-center text-sm font-bold transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

/**
 * Stands in for the results when the followers list looks cut short (GH#327).
 *
 * A warning, not `DiagnosticErrorScreen`: the file was read, and that screen's events count as
 * failed uploads. An account nobody followed for a long time looks the same as a cut list, so the
 * way past is as large as the way to the guide.
 */
export function IncompleteExportNotice({ onOpenAnyway }: { onOpenAnyway: () => void }) {
  const { t } = useTranslation('results');
  const headingRef = useRef<HTMLHeadingElement>(null);

  // It replaces the page the reader was sent to, so a screen reader starts at its title.
  useEffect(() => {
    headingRef.current?.focus();
    trackIncompleteExport('view');
  }, []);

  return (
    <div className="mx-auto max-w-2xl py-6 md:py-16">
      <div className="rounded-4xl border-2 border-amber-200 bg-amber-50 p-6 md:p-12 dark:border-amber-900 dark:bg-amber-950/50">
        <AlertTriangle
          className="mb-4 size-10 text-amber-600 dark:text-amber-400"
          aria-hidden="true"
        />
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="mb-3 scroll-mt-24 font-display text-2xl leading-tight font-extrabold text-balance text-foreground outline-none md:text-3xl"
        >
          {t('caveat.truncated.notice.title')}
        </h1>
        <p className="mb-6 text-base leading-relaxed text-foreground">
          {t('caveat.truncated.notice.body')}
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <PrefixedLink
            to="/upload?step=dateRange"
            state={RETURNS_BACK}
            onClick={() => trackIncompleteExport('guide')}
            className={cn(ACTION_CLASS, 'bg-primary text-primary-foreground')}
          >
            {t('caveat.truncated.notice.guide')}
          </PrefixedLink>
          <button
            type="button"
            onClick={() => {
              onOpenAnyway();
              trackIncompleteExport('open_anyway');
            }}
            className={cn(ACTION_CLASS, 'border-2 border-foreground/40 text-foreground')}
          >
            {t('caveat.truncated.notice.open')}
          </button>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-foreground">
          {t('caveat.truncated.notice.complete')}
        </p>
      </div>
    </div>
  );
}
