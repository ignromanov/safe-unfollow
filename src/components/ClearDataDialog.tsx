import type { RefObject } from 'react';
import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';

export interface ClearDataDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clearPending: boolean;
  clearFailed: boolean;
  onConfirm: () => void;
  /** Radix returns focus to a DialogTrigger; this dialog is opened without one. */
  returnFocusTo?: RefObject<HTMLElement | null>;
}

/**
 * Confirmation modal for clearing locally stored Instagram data.
 *
 * Kept in its own lazy-loaded module so `@radix-ui/react-dialog` (~72 KB) stays
 * out of the initial entry bundle (`Header` mounts on every prerendered page,
 * while this dialog only opens when a user with loaded data clicks Delete).
 */
export function ClearDataDialog({
  open,
  onOpenChange,
  clearPending,
  clearFailed,
  onConfirm,
  returnFocusTo,
}: ClearDataDialogProps) {
  const { t } = useTranslation('common');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        role="alertdialog"
        showCloseButton={false}
        onInteractOutside={e => e.preventDefault()}
        onEscapeKeyDown={e => {
          if (clearPending) e.preventDefault();
        }}
        onCloseAutoFocus={e => {
          const target = returnFocusTo?.current;
          if (!target) return;
          e.preventDefault();
          target.focus();
        }}
        className="rounded-3xl bg-card"
      >
        <DialogHeader className="sm:text-center">
          <div className="mx-auto w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mb-2">
            <Trash2 size={28} aria-hidden="true" className="text-destructive-text" />
          </div>
          <DialogTitle>{t('header.clearDataTitle')}</DialogTitle>
          <DialogDescription>{t('header.clearDataDescription')}</DialogDescription>
        </DialogHeader>
        {clearFailed && (
          <p role="alert" className="text-center text-sm font-medium text-destructive-text">
            {t('header.clearDataFailed')}
          </p>
        )}
        <DialogFooter className="gap-2 sm:justify-center sm:space-x-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={clearPending}
            className="min-h-11 rounded-2xl font-bold"
          >
            {t('buttons.cancel')}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={onConfirm}
            disabled={clearPending}
            aria-busy={clearPending}
            className="min-h-11 rounded-2xl font-bold"
          >
            {t('buttons.clearData')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
