import { useTranslation } from 'react-i18next';

import { Sheet, SheetContent } from '@/components/ui/sheet';

interface RequestQuestionProps {
  open: boolean;
  onConfirm: () => void;
  onNotYet: () => void;
  onClose: () => void;
}

/**
 * What a reader finds on coming back from Instagram. A question, because coming back does not
 * mean the file was requested: they may be here to look up step 2.
 */
export function RequestQuestion({ open, onConfirm, onNotYet, onClose }: RequestQuestionProps) {
  const { t } = useTranslation('upload');

  return (
    <Sheet open={open} onOpenChange={next => !next && onClose()}>
      {/* The title is the whole message, so there is no description to point at. */}
      <SheetContent title={t('question.title')} aria-describedby={undefined}>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex min-h-12 cursor-pointer touch-manipulation items-center justify-center rounded-2xl bg-primary px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-all active:scale-95"
          >
            {t('question.confirm')}
          </button>
          <button
            type="button"
            onClick={onNotYet}
            className="inline-flex min-h-12 cursor-pointer touch-manipulation items-center justify-center px-6 py-3 text-sm font-semibold text-primary-strong underline underline-offset-2 hover:text-primary-strong/80"
          >
            {t('question.notYet')}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
