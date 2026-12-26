import { ListFilter } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  ACCOUNT_LISTS,
  LIST_TINT_CLASS,
  LIST_VISUALS,
  MAIN_LISTS,
  type ListId,
} from './list-visuals';
import { useListEntry, type ListPickerProps } from './use-list-entry';

/** Of the sidebar's "Combine filters": the filter sheet gives focus back to it by id. */
export const COMBINE_ID = 'combine-filters-button';

const GROUPS = [
  { key: 'main', lists: MAIN_LISTS },
  { key: 'accounts', lists: ACCOUNT_LISTS },
] as const;

export function ListMenu({
  onCombine,
  combineId,
  ...picker
}: ListPickerProps & { onCombine: () => void; combineId?: string }) {
  const { openList, onChoose } = picker;
  const { t, i18n } = useTranslation('results');
  const entry = useListEntry(picker);
  const id = useId();

  const row = (list: ListId) => {
    const { name, count, mark, label } = entry(list);
    const isOpen = list === openList;
    if (count === 0 && !isOpen) return null;
    const { icon: Icon, colorClass } = LIST_VISUALS[list];
    return (
      <button
        key={list}
        type="button"
        onClick={() => onChoose(list)}
        aria-current={isOpen ? 'true' : undefined}
        aria-label={label}
        className={cn(
          'flex min-h-[50px] w-full cursor-pointer touch-manipulation items-center gap-3 rounded-2xl px-2 py-1 text-start text-[15px] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/80 lg:min-h-11',
          // The row carries the list's colour for its tint and outline; the text is in ink.
          colorClass,
          isOpen && `font-[650] inset-ring-2 inset-ring-current ${LIST_TINT_CLASS}`
        )}
      >
        <span
          className={cn(
            'grid size-[34px] flex-none place-items-center rounded-[11px]',
            LIST_TINT_CLASS
          )}
        >
          <Icon className="size-[19px]" aria-hidden="true" />
        </span>
        <span data-slot="list-name" className="min-w-0 flex-1 text-foreground">
          {name}
        </span>
        {count !== null && (
          <span data-slot="list-count" className="font-bold tabular-nums text-foreground">
            {mark}
            {count.toLocaleString(i18n.language)}
          </span>
        )}
      </button>
    );
  };

  const inAGroup = GROUPS.some(({ lists }) =>
    (lists as readonly (ListId | null)[]).includes(openList)
  );
  // A list opened from an address may be in neither group; it still has to be marked somewhere.
  const stray = openList !== null && !inAGroup ? openList : null;

  return (
    <div>
      {GROUPS.map(({ key, lists }) => (
        <div key={key} role="group" aria-labelledby={`${id}-${key}`}>
          <p id={`${id}-${key}`} className="mt-5 mb-2 text-sm font-[650] text-muted-foreground">
            {t(`lists.groups.${key}`)}
          </p>
          {key === 'main' && stray !== null && row(stray)}
          {lists.map(row)}
        </div>
      ))}
      <Button
        id={combineId}
        variant="outline"
        onClick={onCombine}
        className="mt-4 min-h-11 w-full text-[15px] font-[650] duration-[140ms] ease-[cubic-bezier(.23,1,.32,1)] active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100"
      >
        <ListFilter aria-hidden="true" />
        {t('lists.combine')}
      </Button>
    </div>
  );
}
