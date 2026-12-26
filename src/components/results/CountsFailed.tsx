import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

/** The lists have no numbers because reading them failed. The list itself stays open. */
export function CountsFailed({ retrying, onRetry }: { retrying: boolean; onRetry: () => void }) {
  const { t } = useTranslation('results');
  return (
    <div
      role="status"
      className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground"
    >
      {t('lists.countsFailed')}
      <Button
        variant="link"
        // Not `disabled`: that would drop the focus. The hook ignores a second press.
        aria-disabled={retrying || undefined}
        onClick={onRetry}
        className="px-1 sm:h-11 aria-disabled:opacity-50"
      >
        {t('lists.retry')}
      </Button>
    </div>
  );
}
