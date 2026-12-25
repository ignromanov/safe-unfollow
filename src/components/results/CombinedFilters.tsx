import type { MouseEvent } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BADGE_CHIP_LABEL_CLASS, BADGE_CHIP_STYLES } from '@/constants/badge-styles';
import { BADGE_ORDER } from '@/core/badges';
import type { BadgeKey } from '@/core/types';
import { cn } from '@/lib/utils';

/** The pressed chip is about to go: the next one takes the focus, or the one before the last. */
function focusNeighbour({ currentTarget }: MouseEvent<HTMLButtonElement>): void {
  const item = currentTarget.closest('li');
  const neighbour = item?.nextElementSibling ?? item?.previousElementSibling;
  neighbour?.querySelector('button')?.focus();
}

/**
 * The filters behind a combined list, each with its own way out. One filter is a list and the
 * heading names it, so there is nothing to draw. In BADGE_ORDER, so chips never change places.
 */
export function CombinedFilters({
  filters,
  onRemove,
}: {
  filters: ReadonlySet<BadgeKey>;
  onRemove: (badge: BadgeKey) => void;
}) {
  const { t } = useTranslation('results');
  if (filters.size < 2) return null;

  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {BADGE_ORDER.filter(badge => filters.has(badge)).map(badge => {
        const label = t(`badges.${badge}`);
        return (
          <li key={badge}>
            <button
              type="button"
              onClick={event => {
                focusNeighbour(event);
                onRemove(badge);
              }}
              aria-label={t('filters.removeOne', { label })}
              className={cn(
                'inline-flex min-h-11 cursor-pointer touch-manipulation items-center gap-1.5 rounded-[14px] border ps-3.5 pe-3 text-start text-sm font-[650] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/80',
                BADGE_CHIP_STYLES[badge],
                BADGE_CHIP_LABEL_CLASS
              )}
            >
              {label}
              <X className="size-4 shrink-0" aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
