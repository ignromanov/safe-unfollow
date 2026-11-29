import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import { isProActive, subscribeUnlock } from '@/lib/export/unlock';
import { openProSheet } from '@/lib/pro/pro-sheet-opener';

const getServerSnapshot = (): boolean => false;

/**
 * "Remove ads" under an ad slot (design §5.4). Small and set apart from the
 * unit: it must not cover the ad or invite an accidental ad click. Hidden for a
 * Pro owner after hydration here, and before it by `html.su-pro [data-pro-hide]`.
 */
export function RemoveAdsLink() {
  const { t } = useTranslation('common');
  const isPro = useSyncExternalStore(subscribeUnlock, isProActive, getServerSnapshot);

  if (isPro || !import.meta.env.VITE_ADSENSE_CLIENT) return null;

  return (
    <button
      type="button"
      data-pro-hide=""
      onClick={() => openProSheet('ads')}
      className="ms-auto mt-2 block min-h-6 cursor-pointer px-1 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
    >
      {t('pro.removeAds')}
    </button>
  );
}
