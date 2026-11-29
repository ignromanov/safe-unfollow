import { Suspense, lazy, memo, useEffect, useState, useSyncExternalStore } from 'react';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import {
  getServerExportOpenerSnapshot,
  hasExportOpener,
  openExportDialog,
  subscribeExportOpener,
} from '@/lib/export/export-opener';
import { forgetExportModal } from '@/lib/export/export-resume';
import { registerProSheetOpener, type ProSheetRequest } from '@/lib/pro/pro-sheet-opener';

// All three are needed only after a press, so none of them ships in the entry chunk.
const ProSheet = lazy(() => import('./ProSheet').then(module => ({ default: module.ProSheet })));
const ProStatusDialog = lazy(() =>
  import('./ProStatusDialog').then(module => ({ default: module.ProStatusDialog }))
);
const LicenseDialog = lazy(() =>
  import('@/components/export/LicenseDialog').then(module => ({ default: module.LicenseDialog }))
);

type Shown = ProSheetRequest & { id: number };

/** Runs inside the Suspense boundary, so only once the sheet's chunk has drawn. */
function ForgetExportResume(): null {
  useEffect(() => {
    forgetExportModal();
  }, []);
  return null;
}

/**
 * Draws whatever `openProSheet` / `openProStatus` asked for (v1.8 · 06).
 * Mounted once in `Layout`, so every page can open the sheet. Renders nothing,
 * and no Suspense boundary, until asked — the prerendered HTML has nothing here
 * to hydrate. memo() because Layout re-renders for unrelated reasons, the same
 * reason `LicenseDialogMount` gives.
 */
export const ProSheetMount = memo(function ProSheetMount() {
  const [shown, setShown] = useState<Shown | null>(null);
  const [isLicenseOpen, setIsLicenseOpen] = useState(false);
  const canContinue = useSyncExternalStore(
    subscribeExportOpener,
    hasExportOpener,
    getServerExportOpenerSnapshot
  );

  useEffect(
    () =>
      registerProSheetOpener(request => {
        setShown(previous => ({ ...request, id: (previous?.id ?? 0) + 1 }));
      }),
    []
  );

  if (shown === null && !isLicenseOpen) return null;

  const close = (open: boolean): void => {
    if (!open) setShown(null);
  };
  // A purchase path, not a refusal: closes without the sheet's dismiss handler.
  const enterKey = (): void => {
    setShown(null);
    setIsLicenseOpen(true);
  };

  return (
    <ErrorBoundary fallback={null}>
      <Suspense fallback={null}>
        {shown?.kind === 'sheet' ? (
          <>
            <ProSheet
              key={shown.id}
              open
              onOpenChange={close}
              source={shown.source}
              rowCount={shown.rowCount}
              onManualEntry={enterKey}
            />
            {shown.source === 'export' ? <ForgetExportResume /> : null}
          </>
        ) : null}
        {shown?.kind === 'status' ? (
          <ProStatusDialog key={shown.id} open onOpenChange={close} onEnterKey={enterKey} />
        ) : null}
        {isLicenseOpen ? (
          <LicenseDialog
            open={isLicenseOpen}
            onOpenChange={setIsLicenseOpen}
            initialKey={null}
            source="manual"
            onContinue={
              canContinue
                ? () => {
                    setIsLicenseOpen(false);
                    openExportDialog();
                  }
                : undefined
            }
          />
        ) : null}
      </Suspense>
    </ErrorBoundary>
  );
});
