import { Sparkles, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { dismissProLapsed } from '@/lib/export/unlock';
import { warmProFlows } from '@/lib/pro/pro-flows-loader';
import { openProSheet } from '@/lib/pro/pro-sheet-opener';

/**
 * "Pro is no longer active" with Renew (design §5.5). Neutral on purpose:
 * `valid:false` is the same for an ended pass, a refund and a disabled key.
 * A strip under the header, not a dialog: it never covers the analysis.
 */
export function ProLapsedBanner() {
  const { t } = useTranslation('common');

  return (
    <div className="border-b border-border bg-card">
      <div className="container mx-auto flex items-center gap-3 px-4 py-2 text-sm">
        {/* Ended (design system: ProChip/ProStatus): card fill, outline spark in
            muted-foreground, no motion, no red. */}
        <Sparkles className="size-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
        <p className="grow">{t('pro.lapsed.text')}</p>
        <button
          type="button"
          onClick={() => openProSheet('expired')}
          onPointerDown={warmProFlows}
          onFocus={warmProFlows}
          className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-2xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Sparkles className="size-4" aria-hidden="true" />
          {t('pro.lapsed.renew')}
        </button>
        <button
          type="button"
          onClick={dismissProLapsed}
          aria-label={t('pro.lapsed.dismiss')}
          className="grid size-11 cursor-pointer place-items-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
