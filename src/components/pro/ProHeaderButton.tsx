import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import { isExportFeatureEnabled, isProActive, subscribeUnlock } from '@/lib/export/unlock';
import { openProSheet, openProStatus } from '@/lib/pro/pro-sheet-opener';

const getServerSnapshot = (): boolean => false;

/**
 * "Pro" in the header on every page (v1.8 · 06, entry chunk — kept minimal: the
 * `pro_header_click` event is sent from the lazy ProFlows once the sheet opens).
 * A Pro owner sees "Pro ✓" and gets the status dialog, never the sale. The
 * prerender draws "Pro"; an owner's label turns to "Pro ✓" on hydration.
 * Absent when checkout is not configured, a build-time constant, so the
 * prerender and the hydrated tree agree.
 */
export function ProHeaderButton() {
  const { t } = useTranslation('common');
  const isPro = useSyncExternalStore(subscribeUnlock, isProActive, getServerSnapshot);

  if (!isExportFeatureEnabled()) return null;

  return (
    <button
      type="button"
      data-pro-header=""
      onClick={() => (isProActive() ? openProStatus() : openProSheet('header'))}
      className="min-h-11 cursor-pointer rounded-xl px-3 py-3 text-xs font-bold text-primary-strong transition-colors hover:bg-[oklch(0.5_0_0_/_0.05)] md:px-3 md:py-2 md:text-sm"
    >
      {t(isPro ? 'pro.header.buttonActive' : 'pro.header.button')}
    </button>
  );
}
