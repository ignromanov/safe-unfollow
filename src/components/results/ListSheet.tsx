import { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { ListMenu } from './ListMenu';
import { ALL_LISTS_ID } from './ListRail';
import type { ReadyMadeId } from '@/lib/results/ready-made';
import type { ListId } from './list-visuals';
import type { ListPickerProps } from './use-list-entry';

export function ListSheet({
  onCombine,
  open,
  onOpenChange,
  fileLine,
  onChoose,
  ...picker
}: ListPickerProps & {
  onCombine: () => void;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  fileLine: string;
}) {
  const { t } = useTranslation('results');
  const { readyMade } = picker;
  const fileLineId = useId();

  // The filter sheet is opening behind this one and takes the focus.
  const combining = useRef(false);

  const choose = (list: ListId) => {
    // Over an open part, its parent is a choice too: the whole list.
    if (list !== picker.openList || readyMade.selected !== null) onChoose(list);
    onOpenChange(false);
  };
  const choosePart = (id: ReadyMadeId) => {
    if (id !== readyMade.selected) readyMade.onChoose(id);
    onOpenChange(false);
  };
  const combine = () => {
    combining.current = true;
    onOpenChange(false);
    onCombine();
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title={<span className="font-display text-[21px] font-extrabold">{t('lists.choose')}</span>}
        aria-describedby={fileLineId}
        className="max-h-[86dvh] bg-background max-sm:rounded-t-[28px] sm:rounded-[28px] [&_[data-slot=sheet-header]]:bg-background"
        onCloseAutoFocus={event => {
          event.preventDefault();
          if (!combining.current) document.getElementById(ALL_LISTS_ID)?.focus();
          combining.current = false;
        }}
      >
        <p id={fileLineId} className="text-sm text-muted-foreground">
          {fileLine}
        </p>
        <ListMenu
          {...picker}
          onChoose={choose}
          readyMade={{ ...readyMade, onChoose: choosePart }}
          onCombine={combine}
        />
      </SheetContent>
    </Sheet>
  );
}
