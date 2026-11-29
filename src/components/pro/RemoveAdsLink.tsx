import { useTranslation } from 'react-i18next';

import { openProSheet } from '@/lib/pro/pro-sheet-opener';

/**
 * "Remove ads" under an ad slot (design §5.4). Small and set apart from the unit:
 * it must not cover the ad or invite an accidental ad click. A Pro owner never
 * sees it: `html.su-pro [data-pro-hide]` hides it before hydration (the head
 * flag) and after an activation (`applyProNow` sets the same class) — a JS check
 * here would only repeat that rule in the entry chunk.
 */
export function RemoveAdsLink() {
  const { t } = useTranslation('common');

  if (!import.meta.env.VITE_ADSENSE_CLIENT) return null;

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
