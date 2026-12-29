import { useTranslation } from 'react-i18next';
import { ProMark } from '@/components/pro/ProMark';
import { Button } from '@/components/ui/button';
import { openProSheet } from '@/lib/pro/pro-sheet-opener';
import { FREE_READY_MADE_NAMES } from '@/lib/results/ready-made-lock';

/** Under the free names of a locked ready-made list: how long it is, and the way to the rest. */
export function ReadyMadeLock({ lockedSize }: { lockedSize: number | null }) {
  const { t } = useTranslation('results');
  if (lockedSize === null) return null;

  return (
    <div className="mt-4 flex flex-col items-center gap-2 text-center">
      <Button
        type="button"
        variant="outline"
        // The label runs to two lines on a phone in several languages.
        className="h-auto min-h-12 max-w-full gap-2 bg-card py-2 font-[650] whitespace-normal sm:h-auto"
        aria-haspopup="dialog"
        onClick={() => openProSheet('lists')}
      >
        <ProMark />
        {t('lists.readyMade.openAll', { total: lockedSize })}
      </Button>
      <p className="text-sm text-muted-foreground">
        {t('lists.readyMade.lockHint', { names: FREE_READY_MADE_NAMES })}
      </p>
    </div>
  );
}
