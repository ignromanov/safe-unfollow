import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import { isExportFeatureEnabled, isProActive, subscribeUnlock } from '@/lib/export/unlock';
import { isKeyless } from '@/lib/pro/edition';
import { warmProFlows } from '@/lib/pro/pro-flows-loader';
import { openProSheet, openProStatus } from '@/lib/pro/pro-sheet-opener';

import { SelfBuildChip } from './SelfBuildChip';

// Unknown until the browser reads the stored license: prerendered and on the
// hydration frame the chip is busy, neither sold nor owned.
const getServerSnapshot = (): boolean | null => null;

/**
 * "Pro" in the header on every page (v1.8 · 06, entry chunk — kept minimal: the
 * `pro_header_click` event is sent from the lazy ProFlows once the sheet opens).
 * A Pro owner sees the filled chip (ProChip Yours: the word stays "Pro", the
 * state is the fill and the filled spark, and the accessible name says it) and
 * gets the status dialog, never the sale.
 * Not drawn when checkout is not configured, a build-time constant, so the prerender and
 * the hydrated tree agree; a build without keys puts its own mark here.
 */
export function ProHeaderButton() {
  const { t } = useTranslation('common');
  const isPro = useSyncExternalStore<boolean | null>(
    subscribeUnlock,
    isProActive,
    getServerSnapshot
  );

  if (isKeyless()) return <SelfBuildChip />;
  if (!isExportFeatureEnabled()) return null;

  // ProChip (design system): a 36px pill inside a 44px hit area. Available is a
  // card fill with the 1.5px gradient outline and an outline spark; Yours is the
  // pro-bg tint, no outline, a filled spark and the label in pro-fg.
  return (
    <button
      type="button"
      data-pro-header=""
      onClick={() => (isProActive() ? openProStatus() : openProSheet('header'))}
      onPointerEnter={warmProFlows}
      onPointerDown={warmProFlows}
      onFocus={warmProFlows}
      className="grid min-h-11 shrink-0 place-items-center rounded-full"
      aria-label={isPro ? t('pro.header.activeAria') : undefined}
      aria-busy={isPro === null || undefined}
    >
      <span className={`pro-chip ${isPro ? 'pro-chip-yours' : 'pro-outline'}`}>
        {/* ProMark, inlined to keep it out of the entry chunk; a Yours chip fills it in CSS. */}
        <span aria-hidden="true" className="pro-mark size-[18px]" />
        {t('pro.header.button')}
      </span>
    </button>
  );
}
