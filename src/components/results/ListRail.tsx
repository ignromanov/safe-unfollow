import { List } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { RAIL_ITEM, RAIL_NAME } from './layout-class';
import { LIST_TINT_CLASS, LIST_VISUALS, MAIN_LISTS, type ListId } from './list-visuals';
import { useListEntry, type ListPickerProps } from './use-list-entry';

/** The sheet gives focus back to this button by id: it has no Radix trigger to return to. */
export const ALL_LISTS_ID = 'all-lists-button';

const COMPACT_ABOVE = 9999;
// The scroller's ps-3 and pe-[21px]: the second one is the 18px fade and an item's 3px focus ring.
const START_INSET = 12;
const END_INSET = 21;

/** Moves the rail, never the page, until the item is clear of both insets. */
function showItem(scroller: HTMLElement, item: Element | null) {
  const view = scroller.getBoundingClientRect();
  // No width: the rail is hidden, as it is from `lg`.
  if (!item || view.width === 0) return;

  const rtl = scroller.closest('[dir]')?.getAttribute('dir') === 'rtl';
  const min = view.left + (rtl ? END_INSET : START_INSET);
  const max = view.right - (rtl ? START_INSET : END_INSET);
  const { left, right } = item.getBoundingClientRect();
  const distance = left < min ? left - min : right > max ? right - max : 0;
  if (distance !== 0) scroller.scrollBy({ left: distance, behavior: 'instant' });
}

const ITEM = `${RAIL_ITEM} group cursor-pointer touch-manipulation rounded-2xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/80`;
const CIRCLE =
  'relative mt-[3px] mb-[13px] grid size-[54px] place-items-center rounded-full transition-transform duration-[140ms] ease-[cubic-bezier(.23,1,.32,1)] group-active:scale-[0.97] motion-reduce:transition-none motion-reduce:group-active:scale-100';

export function ListRail({
  onOpenMenu,
  menuOpen,
  ...picker
}: ListPickerProps & { onOpenMenu: () => void; menuOpen: boolean }) {
  const { openList, counts, onChoose } = picker;
  const { t, i18n } = useTranslation('results');
  const entry = useListEntry(picker);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const isMain = (list: ListId) => (MAIN_LISTS as readonly ListId[]).includes(list);
  const lists: ListId[] = [
    ...(openList !== null && !isMain(openList) ? [openList] : []),
    ...MAIN_LISTS.filter(list => list === openList || counts === null || counts[list] > 0),
  ];
  // The order too: counts arriving late remove empty lists and shift the open one.
  const order = lists.join();

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller) showItem(scroller, scroller.querySelector('[aria-current="true"]'));
  }, [openList, order]);

  const compact = new Intl.NumberFormat(i18n.language, { notation: 'compact' });

  return (
    <nav aria-label={t('lists.railLabel')} className="-ms-4 mb-3 flex items-start">
      <div
        ref={scrollerRef}
        // The browser leaves an item that is half behind the fade where it is. Keyboard only: a
        // press must not move the rail under the finger.
        onFocus={event => {
          if (event.target.matches(':focus-visible')) showItem(event.currentTarget, event.target);
        }}
        className="no-scrollbar flex min-w-0 flex-1 gap-1 overflow-x-auto scroll-ps-3 scroll-pe-[21px] py-1 ps-3 pe-[21px] [mask-image:linear-gradient(90deg,#000_calc(100%-18px),transparent)] rtl:[mask-image:linear-gradient(270deg,#000_calc(100%-18px),transparent)]"
      >
        {lists.map(list => {
          const { name, count, mark, label } = entry(list);
          const { icon: Icon, colorClass } = LIST_VISUALS[list];
          const isOpen = list === openList;
          return (
            <button
              key={list}
              type="button"
              onClick={() => onChoose(list)}
              aria-current={isOpen ? 'true' : undefined}
              aria-label={label}
              className={ITEM}
            >
              <span
                className={cn(
                  CIRCLE,
                  colorClass,
                  LIST_TINT_CLASS,
                  isOpen && 'ring-[2.5px] ring-current ring-offset-[2.5px] ring-offset-background'
                )}
              >
                <Icon className="size-[25px]" aria-hidden="true" />
                {count !== null && (
                  <span className="absolute inset-x-0 -bottom-[9px] flex justify-center">
                    {/* The border takes the list's colour from here, the digits stay in ink. */}
                    <span
                      data-slot="list-count"
                      className={cn(
                        'rounded-full border bg-card px-[7px] leading-[18px] whitespace-nowrap',
                        isOpen && 'border-[1.5px] border-current'
                      )}
                    >
                      <span
                        data-slot="list-count-text"
                        className="text-xs font-[750] tabular-nums text-foreground"
                      >
                        {mark}
                        {count > COMPACT_ABOVE
                          ? compact.format(count)
                          : count.toLocaleString(i18n.language)}
                      </span>
                    </span>
                  </span>
                )}
              </span>
              <span
                data-slot="list-name"
                className={cn(
                  RAIL_NAME,
                  isOpen ? 'font-[650] text-foreground' : 'text-muted-foreground'
                )}
              >
                {name}
              </span>
            </button>
          );
        })}
      </div>
      <button
        id={ALL_LISTS_ID}
        type="button"
        onClick={onOpenMenu}
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
        className={cn(ITEM, 'pt-1')}
      >
        <span className={cn(CIRCLE, 'border-[1.5px] border-border bg-card text-primary-strong')}>
          <List className="size-[25px]" aria-hidden="true" />
        </span>
        <span data-slot="list-name" className={cn(RAIL_NAME, 'font-[650] text-primary-strong')}>
          {t('lists.allLists')}
        </span>
      </button>
    </nav>
  );
}
