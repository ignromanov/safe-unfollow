import { useTranslation } from 'react-i18next';

import { isExportFeatureEnabled } from '@/lib/export/unlock';
import { openProSheet } from '@/lib/pro/pro-sheet-opener';

/**
 * "Remove ads" under an ad slot (design §5.4). Small, and 24px clear of the unit
 * (`mt-6`): a thumb that misses it must not land on the creative above. A Pro owner never
 * sees it: `html.su-pro [data-pro-hide]` hides it before hydration (the head
 * flag) and after an activation (`applyProNow` sets the same class) — a JS check
 * here would only repeat that rule in the entry chunk.
 */
export function RemoveAdsLink({ slot }: { slot: string | undefined }) {
  const { t } = useTranslation('common');

  // Only under a unit that can render, and only when the sheet can sell.
  if (!import.meta.env.VITE_ADSENSE_CLIENT || !slot || !isExportFeatureEnabled()) return null;

  return (
    <button
      type="button"
      data-pro-hide=""
      onClick={() => openProSheet('ads')}
      className="ms-auto mt-6 block min-h-6 cursor-pointer px-1 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
    >
      {t('pro.removeAds')}
    </button>
  );
}
