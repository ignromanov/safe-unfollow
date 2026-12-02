import { X } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { BADGE_ORDER } from '@/core/badges';
import { BADGE_CHIP_LABEL_CLASS, BADGE_CHIP_STYLES } from '@/constants/badge-styles';
import type { BadgeKey } from '@/core/types';

interface AppliedFiltersProps {
  selectedFilters: Set<BadgeKey>;
  onRemove: (badge: BadgeKey) => void;
  onClearAll: () => void;
}

/**
 * What is currently filtering the list, by name.
 *
 * A lit control in the option space cannot carry this: it lights identically
 * whether the reader tapped it or arrived with it already on, and a state with
 * no transient gives perception nothing to attach to. That is why this row
 * exists separately from the sheet rather than inside it.
 *
 * Ordered by BADGE_ORDER rather than by insertion, so the row does not reshuffle
 * as filters are added and removed.
 *
 * Each chip carries its own badge's hue, the same one the account rows use, so
 * the row that says what is filtering the list speaks the product's colour
 * language rather than one shared blue. The hue reaches the chip through the
 * tint and the border only — `BADGE_CHIP_STYLES` deliberately has no text
 * colour, because the row badges' hued text is what GH#211 measured failing
 * WCAG AA on `--card`.
 */
export const AppliedFilters = memo(function AppliedFilters({
  selectedFilters,
  onRemove,
  onClearAll,
}: AppliedFiltersProps) {
  const { t } = useTranslation('results');

  if (selectedFilters.size === 0) return null;

  const applied = BADGE_ORDER.filter(badge => selectedFilters.has(badge));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-black text-foreground uppercase tracking-widest">
          {t('filters.applied')}
        </h2>
        <button
          type="button"
          onClick={onClearAll}
          className="cursor-pointer inline-flex min-h-11 items-center px-2 -me-2 text-xs font-black text-rose-600 dark:text-rose-400 uppercase tracking-widest hover:underline"
        >
          {t('filters.reset')}
        </button>
      </div>
      <ul className="flex flex-wrap gap-2">
        {applied.map(badge => {
          const label = t(`badges.${badge}`);
          return (
            <li key={badge}>
              <button
                type="button"
                onClick={() => onRemove(badge)}
                aria-label={t('filters.removeOne', { label })}
                className={`cursor-pointer flex min-h-10 sm:min-h-8 items-center gap-1.5 ps-3 pe-2 py-2 sm:py-1.5 rounded-full text-xs font-bold border ${BADGE_CHIP_STYLES[badge]} ${BADGE_CHIP_LABEL_CLASS}`}
              >
                {label}
                <X size={13} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
});
