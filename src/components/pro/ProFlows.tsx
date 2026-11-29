import { Suspense, lazy, useEffect, useState, useSyncExternalStore } from 'react';

import { ProSheet } from '@/components/pro/ProSheet';
import { ProStatusDialog } from '@/components/pro/ProStatusDialog';
import {
  getServerExportOpenerSnapshot,
  hasExportOpener,
  openExportDialog,
  subscribeExportOpener,
} from '@/lib/export/export-opener';
import { forgetExportModal } from '@/lib/export/export-resume';
import { isProActive } from '@/lib/export/unlock';
import { pageOf } from '@/lib/pro/pro-page';
import type { ProSheetRequest } from '@/lib/pro/pro-sheet-opener';
import { analytics } from '@/lib/stats';

// Heavier than the sheet and needed only by readers who already bought.
const LicenseDialog = lazy(() =>
  import('@/components/export/LicenseDialog').then(module => ({ default: module.LicenseDialog }))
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
  const canContinue = useSyncExternalStore(
    subscribeExportOpener,
    hasExportOpener,
    getServerExportOpenerSnapshot
  );

  useEffect(() => {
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
  const enterKey = (): void => setView('license');

  if (view === 'license') {
    return (
      <Suspense fallback={null}>
        <LicenseDialog
          open
          onOpenChange={close}
          initialKey={null}
          source="manual"
          onContinue={
            canContinue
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
    return <ProStatusDialog open onOpenChange={close} onEnterKey={enterKey} />;
  }

  return (
    <ProSheet
      open
      onOpenChange={close}
      source={request.source}
      rowCount={request.rowCount}
      onManualEntry={enterKey}
    />
  );
}
