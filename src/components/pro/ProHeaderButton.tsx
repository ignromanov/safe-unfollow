import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';

import { SUPPORTED_LANGUAGES } from '@/config/languages';
import { isExportFeatureEnabled, isProActive, subscribeUnlock } from '@/lib/export/unlock';
import { openProSheet, openProStatus } from '@/lib/pro/pro-sheet-opener';
import { analytics } from '@/lib/stats';
import type { ProPage } from '@/lib/stats/pro-events';

const NAMED_PAGES: readonly ProPage[] = ['upload', 'results', 'sample', 'privacy', 'terms'];

/** The page a header press came from, language prefix dropped (closed vocabulary). */
export function pageOf(pathname: string): ProPage {
  const parts = pathname.split('/').filter(Boolean);
  const lead = parts[0];
  if (lead !== undefined && (SUPPORTED_LANGUAGES as readonly string[]).includes(lead)) {
    parts.shift();
  }
  const first = parts[0];
  if (first === undefined) return 'home';
  return (NAMED_PAGES as readonly string[]).includes(first) ? (first as ProPage) : 'other';
}

const getServerSnapshot = (): boolean => false;

/**
 * "Pro" in the header on every page (v1.8 · 06, entry chunk — keep it small).
 * A Pro owner sees "Pro ✓" and gets the status dialog, never the sale. The
 * prerender draws "Pro"; an owner's label turns to "Pro ✓" on hydration.
 * Absent when checkout is not configured, a build-time constant, so the
 * prerender and the hydrated tree agree.
 */
export function ProHeaderButton() {
  const { t } = useTranslation('common');
  const { pathname } = useLocation();
  const isPro = useSyncExternalStore(subscribeUnlock, isProActive, getServerSnapshot);

  if (!isExportFeatureEnabled()) return null;

  const handleClick = (): void => {
    if (isProActive()) {
      openProStatus();
      return;
    }
    analytics.proHeaderClick(pageOf(pathname));
    openProSheet('header');
  };

  return (
    <button
      type="button"
      data-pro-header=""
      onClick={handleClick}
      aria-label={t(isPro ? 'pro.header.ariaActive' : 'pro.header.aria')}
      className="cursor-pointer rounded-xl px-3 py-3 text-xs font-bold text-primary-strong transition-colors hover:bg-[oklch(0.5_0_0_/_0.05)] md:px-3 md:py-2 md:text-sm"
    >
      {t(isPro ? 'pro.header.buttonActive' : 'pro.header.button')}
    </button>
  );
}
