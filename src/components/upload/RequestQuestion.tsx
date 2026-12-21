import { useTranslation } from 'react-i18next';

import { Sheet, SheetContent } from '@/components/ui/sheet';

interface RequestQuestionProps {
  open: boolean;
  onConfirm: () => void;
  onNotYet: () => void;
  onClose: () => void;
}

// One class for both answers: a filled one would be tapped by a reader who is only lost.
const ANSWER_CLASS =
  'inline-flex min-h-12 cursor-pointer touch-manipulation items-center justify-center rounded-2xl border border-border bg-card px-6 py-3 text-center text-sm font-bold text-foreground shadow-xs transition-transform hover:bg-accent active:scale-95';

/**
 * What a reader finds on coming back from Instagram. A question, because coming back does not
 * mean the file was requested: they may be here to look up step 2.
 */
export function RequestQuestion({ open, onConfirm, onNotYet, onClose }: RequestQuestionProps) {
  const { t } = useTranslation('upload');

  return (
    <Sheet open={open} onOpenChange={next => !next && onClose()}>
      {/* The title is the whole message, so there is no description to point at. */}
      <SheetContent
        title={
          <span className="flex items-center gap-3.5">
            <img
              src="/pip-question.webp"
              alt=""
              width={88}
              height={88}
              decoding="async"
              className="-my-1.5 -ms-2 size-22 shrink-0"
            />
            <span className="font-display text-[19px] font-bold leading-tight text-balance">
              {t('question.title')}
            </span>
          </span>
        }
        aria-describedby={undefined}
      >
        <div className="flex flex-col gap-2 pt-2">
          <button type="button" onClick={onConfirm} className={ANSWER_CLASS}>
            {t('question.confirm')}
          </button>
          <button type="button" onClick={onNotYet} className={ANSWER_CLASS}>
            {t('question.notYet')}
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
