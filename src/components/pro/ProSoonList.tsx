import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { SoonFeature } from '@/lib/stats/pro-events';

const SOON: readonly SoonFeature[] = [
  'queue',
  'no_daily_limit',
  'suggestions',
  'smart_lists',
  'date_sort',
];

export interface ProSoonListProps {
  expanded: SoonFeature | null;
  onToggle: (feature: SoonFeature) => void;
}

/** The five greyed "soon" rows (design §5.3), headed like the sheet's section label. */
export function ProSoonList({ expanded, onToggle }: ProSoonListProps) {
  const { t } = useTranslation('common');

  return (
    <section aria-labelledby="pro-soon-heading" className="flex flex-col gap-1">
      <h3
        id="pro-soon-heading"
        className="font-sans text-xs leading-4 font-bold tracking-[0.06em] text-muted-foreground uppercase"
      >
        {t('pro.sheet.soonHeading')}
      </h3>
      <ul className="flex flex-col">
        {SOON.map(feature => {
          const isExpanded = expanded === feature;
          return (
            <li key={feature}>
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => onToggle(feature)}
                className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md text-start text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                {/* Not available yet: the Ended look of the mark, muted, no gradient. */}
                <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-muted">
                  <Sparkles className="size-4" aria-hidden="true" />
                </span>
                <span className="grow">{t(`pro.sheet.soon.${feature}.title`)}</span>
                <span className="inline-flex h-[22px] shrink-0 items-center rounded-full bg-muted px-2 text-[11px] leading-none font-bold">
                  {t('pro.sheet.soonTag')}
                </span>
              </button>
              {isExpanded ? (
                <p className="ps-12 pb-2 text-xs leading-[17px] text-muted-foreground">
                  {t(`pro.sheet.soon.${feature}.hint`)}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
