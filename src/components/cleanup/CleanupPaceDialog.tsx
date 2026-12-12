import { useTranslation } from 'react-i18next';

import { ExportSheet } from '@/components/export/ExportSheet';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export interface CleanupPaceDialogProps {
  open: boolean;
  recommendedPace: number;
  onStopForToday: () => void;
  onContinueAnyway: () => void;
  onCancel: () => void;
}

export function CleanupPaceDialog({
  open,
  recommendedPace,
  onStopForToday,
  onContinueAnyway,
  onCancel,
}: CleanupPaceDialogProps) {
  const { t } = useTranslation('results');

  return (
    <ExportSheet
      open={open}
      onOpenChange={next => {
        if (!next) onCancel();
      }}
    >
      <div className="flex flex-col gap-4">
        <div
          className="mx-auto -mt-2 h-1 w-9 rounded-full bg-border sm:hidden"
          aria-hidden="true"
        />

        <DialogHeader className="pe-8 text-start">
          <DialogTitle className="font-display text-lg font-bold leading-snug text-foreground">
            {t('cleanup.paceDialog.title')}
          </DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-muted-foreground">
            {t('cleanup.paceDialog.description', { pace: recommendedPace })}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <Button
            type="button"
            size="lg"
            onClick={onStopForToday}
            className="min-h-12 w-full rounded-2xl touch-manipulation"
          >
            {t('cleanup.paceDialog.stopForToday')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onContinueAnyway}
            className="min-h-12 w-full rounded-2xl touch-manipulation"
          >
            {t('cleanup.paceDialog.continueAnyway')}
          </Button>
        </div>
      </div>
    </ExportSheet>
  );
}
