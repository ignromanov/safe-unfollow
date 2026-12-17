import { Suspense, lazy, useEffect, useState, useSyncExternalStore } from 'react';

import { ProSheet, type ManualEntryState } from '@/components/pro/ProSheet';
import { ProStatusDialog } from '@/components/pro/ProStatusDialog';
import { SelfBuildDialog } from '@/components/pro/SelfBuildDialog';
import {
  getServerExportOpenerSnapshot,
  hasExportOpener,
  openExportDialog,
  subscribeExportOpener,
} from '@/lib/export/export-opener';
import { forgetExportModal } from '@/lib/export/export-resume';
import { isProActive } from '@/lib/export/unlock';
import { isKeyless } from '@/lib/pro/edition';
import { pageOf } from '@/lib/pro/pro-page';
import type { ProSheetRequest } from '@/lib/pro/pro-sheet-opener';
import { analytics } from '@/lib/stats';

// Heavier than the sheet and needed only by readers who already bought.
const loadLicenseDialog = () => import('@/components/export/LicenseDialog');
const LicenseDialog = lazy(() =>
  loadLicenseDialog().then(module => ({ default: module.LicenseDialog }))
);

export interface ProFlowsProps {
  request: ProSheetRequest;
  /** Everything this request opened is closed. */
  onDone: () => void;
}

/**
 * Everything one `openProSheet` / `openProStatus` request can lead to: the sheet
 * or the status dialog, then manual key entry. One lazy chunk, so the entry chunk
 * carries a single `import()` for all of it (v1.8 · 06, `perf:budget`).
 */
export function ProFlows({ request, onDone }: ProFlowsProps) {
  const [view, setView] = useState<'request' | 'license'>('request');
  const [manualEntry, setManualEntry] = useState<ManualEntryState>('idle');
  const canContinue = useSyncExternalStore(
    subscribeExportOpener,
    hasExportOpener,
    getServerExportOpenerSnapshot
  );

  useEffect(() => {
    // "Enter another key" is one of the status dialog's two actions: warm its chunk.
    if (request.kind === 'status') loadLicenseDialog().catch(() => {});
    if (request.kind !== 'sheet') return;
    // The sheet drew, so the note a chunk-failure reload would resume from is spent.
    if (request.source === 'export') forgetExportModal();
    // Sent here rather than from the header button, which lives in the entry chunk.
    if (request.source === 'header') analytics.proHeaderClick(pageOf(window.location.pathname));
  }, [request]);

  const close = (open: boolean): void => {
    if (!open) onDone();
  };
  // A purchase path, not a refusal: leaves the sheet without its dismiss handler.
  // The sheet stays, its link busy, until the key dialog's chunk is here: switching
  // first left a blank screen for as long as the chunk took.
  const enterKey = (): void => {
    if (manualEntry === 'loading') return;
    setManualEntry('loading');
    loadLicenseDialog().then(
      () => setView('license'),
      () => setManualEntry('failed')
    );
  };

  // Nothing can be bought or activated here, whichever button asked.
  if (isKeyless()) return <SelfBuildDialog onOpenChange={close} />;

  if (view === 'license') {
    return (
      <Suspense fallback={null}>
        <LicenseDialog
          open
          onOpenChange={close}
          initialKey={null}
          source="manual"
          purchaseSource={request.kind === 'sheet' ? request.source : undefined}
          onContinue={
            // Only an export purchase continues into the format dialog; from anywhere else,
            // e.g. the cleanup quota, plain "Done" closes onto what is open underneath.
            canContinue && request.kind === 'sheet' && request.source === 'export'
              ? () => {
                  onDone();
                  openExportDialog();
                }
              : undefined
          }
        />
      </Suspense>
    );
  }

  // A Pro owner is never sold Pro: a purchase in another tab makes this tab Pro
  // without html.su-pro, so a stray "Remove ads" or an export resume lands here.
  if (request.kind === 'status' || isProActive()) {
    return (
      <ProStatusDialog open onOpenChange={close} onEnterKey={enterKey} manualEntry={manualEntry} />
    );
  }

  return (
    <ProSheet
      open
      onOpenChange={close}
      source={request.source}
      rowCount={request.rowCount}
      dailyLimit={request.dailyLimit}
      afterSave={request.afterSave}
      onManualEntry={enterKey}
      manualEntry={manualEntry}
    />
  );
}
