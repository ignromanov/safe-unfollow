import { ArrowUpDown, Check } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ProMark } from '@/components/pro/ProMark';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import type { ListOrder } from '@/hooks/useListOrder';
import { openProSheet } from '@/lib/pro/pro-sheet-opener';
import { cn } from '@/lib/utils';
import { RESULTS_FIELD_HEIGHT } from './layout-class';

const GROUPS = [
  { key: 'name', orders: ['az', 'za'] },
  { key: 'date', orders: ['oldest', 'newest'] },
] as const;

const LABEL_KEY = {
  az: 'sort.azLabel',
  za: 'sort.zaLabel',
  oldest: 'sort.oldest',
  newest: 'sort.newest',
} as const satisfies Record<ListOrder, string>;

export interface SortControlProps {
  order: ListOrder;
  /** A row of the open list has a date. Without one there is nothing to sort by. */
  hasDates: boolean;
  /** The reader has Pro. Without it the date orders are shown and lead to the Pro sheet. */
  datesAllowed: boolean;
  onChoose: (order: ListOrder) => void;
}

/** The order the rows are in, and the sheet that changes it. */
export function SortControl({ order, hasDates, datesAllowed, onChoose }: SortControlProps) {
  const { t } = useTranslation('results');
  const { t: tCommon } = useTranslation('common');
  const [open, setOpen] = useState(false);
  const openerId = useId();
  const groupId = useId();
  const wantsPro = useRef(false);

  const choose = (next: ListOrder, locked: boolean) => {
    if (locked) wantsPro.current = true;
    else onChoose(next);
    setOpen(false);
  };

  const row = (option: ListOrder, locked: boolean) => {
    const current = option === order;
    return (
      <button
        key={option}
        type="button"
        onClick={() => choose(option, locked)}
        aria-current={current ? 'true' : undefined}
        className={cn(
          'flex min-h-[50px] w-full cursor-pointer touch-manipulation items-center gap-3 rounded-2xl px-3 py-2 text-start text-[15px] outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/80',
          current && 'bg-muted font-[650]'
        )}
      >
        <span className="min-w-0 flex-1">{t(LABEL_KEY[option])}</span>
        {locked && (
          <span className="inline-flex flex-none items-center gap-1 text-sm font-bold text-pro-fg">
            <ProMark className="size-4" />
            {tCommon('pro.header.button')}
          </span>
        )}
        {current && <Check className="size-5 flex-none text-primary-strong" aria-hidden="true" />}
      </button>
    );
  };

  return (
    <>
      {/* Never filled: the filled button on this page is the action the open list asks for. */}
      <Button
        id={openerId}
        type="button"
        variant="outline"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={cn(
          // Two lines in the languages whose date orders are long: the search field needs the width.
          'max-w-[45%] shrink-0 bg-card px-3.5 text-start leading-tight font-[650] whitespace-normal',
          RESULTS_FIELD_HEIGHT
        )}
      >
        <ArrowUpDown className="size-[18px]" aria-hidden="true" />
        <span className="min-w-0">
          <span className="sr-only">{t('sort.title')}:</span> {t(LABEL_KEY[order])}
        </span>
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          title={<span className="font-display text-[21px] font-extrabold">{t('sort.title')}</span>}
          aria-describedby={undefined}
          className="bg-background max-sm:rounded-t-[28px] sm:max-w-sm sm:rounded-[28px] [&_[data-slot=sheet-header]]:bg-background"
          onCloseAutoFocus={event => {
            event.preventDefault();
            document.getElementById(openerId)?.focus();
            // After the focus is back: the Pro sheet returns it to where it was on opening.
            if (wantsPro.current) openProSheet('sort');
            wantsPro.current = false;
          }}
        >
          {hasDates ? (
            GROUPS.map(({ key, orders }) => (
              // Named: "Oldest first" alone does not say what is old, the account or the follow.
              <div
                key={key}
                role="group"
                aria-labelledby={`${groupId}-${key}`}
                className={cn('flex flex-col gap-1', key === 'date' && 'mt-4')}
              >
                <p
                  id={`${groupId}-${key}`}
                  className="mb-1 px-3 text-sm font-[650] text-muted-foreground"
                >
                  {t(`sort.groups.${key}`)}
                </p>
                {orders.map(option => row(option, key === 'date' && !datesAllowed))}
              </div>
            ))
          ) : (
            <div className="flex flex-col gap-1">
              {GROUPS[0].orders.map(option => row(option, false))}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

/** Under the search field. The live region is there before its text, or it would announce nothing. */
export function UndatedNote({ shown }: { shown: boolean }) {
  const { t } = useTranslation('results');
  return (
    <div aria-live="polite">
      {shown && <p className="mb-3 text-sm text-muted-foreground">{t('sort.undatedNote')}</p>}
    </div>
  );
}
