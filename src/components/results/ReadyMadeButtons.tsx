import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import type { OfferedReadyMade, ReadyMadeCounts, ReadyMadeId } from '@/lib/results/ready-made';
import { READY_MADE_ROW } from './layout-class';
import { LIST_TINT_CLASS } from './list-visuals';
import { readyMadeVisual } from './ready-made-visuals';
import { showItem } from './scroll-into-row';

/**
 * The parts of the open list, under its heading. A second press on the open one closes it.
 *
 * Nothing about a button may change its width: the cross takes the icon's place and the border is
 * there from the start, so the button stays under the finger that pressed it.
 */
export function ReadyMadeButtons({
  offered,
  counts,
  selected,
  onChoose,
}: {
  offered: OfferedReadyMade[];
  /** `null`: not known, so there is nothing to offer. */
  counts: ReadyMadeCounts | null;
  selected: ReadyMadeId | null;
  onChoose: (id: ReadyMadeId) => void;
}) {
  const { t, i18n } = useTranslation('results');
  const rowRef = useRef<HTMLDivElement>(null);

  // The row is one element for every list, and keeps its place when the buttons in it are others.
  const ids = offered.map(({ id }) => id).join();
  useEffect(() => {
    if (rowRef.current) rowRef.current.scrollLeft = 0;
  }, [ids]);

  useEffect(() => {
    const row = rowRef.current;
    if (row) showItem(row, row.querySelector('[aria-pressed="true"]'));
  }, [selected]);

  const sized = offered.flatMap(({ id, standalone }) => {
    const count = counts?.[id];
    return count === undefined ? [] : [{ id, standalone, count }];
  });
  if (sized.length === 0) return null;

  return (
    <div
      ref={rowRef}
      role="group"
      aria-label={t('lists.readyMade.group')}
      onFocus={event => {
        if (event.target.matches(':focus-visible')) showItem(event.currentTarget, event.target);
      }}
      className={READY_MADE_ROW}
    >
      {sized.map(({ id, standalone, count }) => {
        const isOpen = id === selected;
        const { icon, colorClass } = readyMadeVisual(id);
        const Icon = isOpen ? X : icon;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={isOpen}
            onClick={() => onChoose(id)}
            className={cn(
              // 38px to look at, 44px to press.
              'relative inline-flex h-[38px] flex-none cursor-pointer touch-manipulation items-center gap-1.5 rounded-full border-[1.5px] px-3 text-sm font-[650] whitespace-nowrap outline-none after:absolute after:-inset-x-1 after:-inset-y-[4.5px] focus-visible:ring-[3px] focus-visible:ring-ring/80',
              colorClass,
              isOpen ? `border-current ${LIST_TINT_CLASS}` : 'border-border bg-card'
            )}
          >
            <Icon className={cn('size-4 flex-none', isOpen && 'fill-none')} aria-hidden="true" />
            <span className="text-foreground">
              {standalone
                ? t(`lists.readyMade.standalone.${id as StandaloneId}`)
                : t(`lists.readyMade.chip.${id}`)}{' '}
              <span className="font-bold tabular-nums">{count.toLocaleString(i18n.language)}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** `offeredUnder` marks only these two: the parts of "Following". */
type StandaloneId = 'followedLast30d' | 'followedOver5y';
