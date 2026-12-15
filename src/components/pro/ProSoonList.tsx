import { ChevronDown, Sparkles } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SOON_FEATURES, type SoonFeature } from '@/lib/stats/pro-events';

export interface ProSoonListProps {
  expanded: SoonFeature | null;
  onToggle: (feature: SoonFeature) => void;
  /** The folded list was opened. Called every time; the sheet counts the first. */
  onOpen: () => void;
}

/**
 * The three greyed "soon" rows, folded into one row that opens them. Folded
 * because open rows push the passes and pay button below the fold on small
 * phones. Each row opens its
 * own hint, and that is what counts as interest.
 */
export function ProSoonList({ expanded, onToggle, onOpen }: ProSoonListProps) {
  const { t } = useTranslation('common');
  const [open, setOpen] = useState(false);
  const listId = useId();

  return (
    <section className="flex flex-col">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
          if (!open) onOpen();
          setOpen(!open);
        }}
        className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md text-start text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        {/* Not available yet: the Ended look of the mark, muted, no gradient. */}
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted">
          <Sparkles className="size-4" aria-hidden="true" />
        </span>
        <span className="grow font-medium">{t('pro.sheet.soonSummary')}</span>
        <ChevronDown
          className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      {open ? (
        <ul id={listId} className="flex flex-col ps-12">
          {SOON_FEATURES.map(feature => {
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
                  <span className="inline-flex h-5.5 shrink-0 items-center rounded-full bg-muted px-2 text-xs leading-none font-bold">
                    {t('pro.sheet.soonTag')}
                  </span>
                </button>
                {isExpanded ? (
                  <p className="pb-2 text-xs leading-snug text-muted-foreground">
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
