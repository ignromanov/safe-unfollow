import { ChevronDown, Sparkles } from 'lucide-react';
import { useId, useState } from 'react';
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

/**
 * The five greyed "soon" rows (design §5.3), folded into one row that opens them.
 * Folded because five 44px rows pushed the passes and the pay button below the
 * fold on every phone: the sheet measured 967px of content in a 760px sheet at
 * 390x844. Each row still opens its own hint, and that is what counts as interest.
 */
export function ProSoonList({ expanded, onToggle }: ProSoonListProps) {
  const { t } = useTranslation('common');
  const [open, setOpen] = useState(false);
  const listId = useId();

  return (
    <section className="flex flex-col">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(value => !value)}
        className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md text-start text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        {/* Not available yet: the Ended look of the mark, muted, no gradient. */}
        <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-muted">
          <Sparkles className="size-4" aria-hidden="true" />
        </span>
        <span className="grow font-medium">
          {t('pro.sheet.soonSummary', { count: SOON.length })}
        </span>
        <ChevronDown
          className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      {open ? (
        <ul id={listId} className="flex flex-col ps-12">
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
                  <span className="grow">{t(`pro.sheet.soon.${feature}.title`)}</span>
                  <span className="inline-flex h-[22px] shrink-0 items-center rounded-full bg-muted px-2 text-[11px] leading-none font-bold">
                    {t('pro.sheet.soonTag')}
                  </span>
                </button>
                {isExpanded ? (
                  <p className="pb-2 text-xs leading-[17px] text-muted-foreground">
                    {t(`pro.sheet.soon.${feature}.hint`)}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
