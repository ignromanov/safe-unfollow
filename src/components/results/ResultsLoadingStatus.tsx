import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * The one spoken "loading" on /results. Visually hidden; filled after mount, because a live
 * region announces changes and not the content it was created with — and so the prerender
 * never carries the string.
 */
export function ResultsLoadingStatus({ busy }: { busy: boolean }) {
  const { t } = useTranslation('results');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <div role="status" className="sr-only">
      {mounted && busy ? t('loading.status') : ''}
    </div>
  );
}
