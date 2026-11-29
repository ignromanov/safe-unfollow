import { Suspense, lazy, memo, useEffect, useState } from 'react';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { registerProSheetOpener, type ProSheetRequest } from '@/lib/pro/pro-sheet-opener';

// One import() for the sheet, the status dialog and key entry: each dynamic import
// from the entry chunk also writes its dependency list into it.
const ProFlows = lazy(() => import('./ProFlows').then(module => ({ default: module.ProFlows })));

type Shown = { request: ProSheetRequest; id: number };

/**
 * Draws whatever `openProSheet` / `openProStatus` asked for (v1.8 · 06). Mounted
 * once in `Layout`, so every page can open the sheet. Renders nothing, and no
 * Suspense boundary, until asked — the prerendered HTML has nothing here to
 * hydrate. memo() because Layout re-renders for unrelated reasons, the same
 * reason `LicenseDialogMount` gives.
 */
export const ProSheetMount = memo(function ProSheetMount() {
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(
    () =>
      registerProSheetOpener(request => {
        setShown(previous => ({ request, id: (previous?.id ?? 0) + 1 }));
      }),
    []
  );

  if (shown === null) return null;

  return (
    // Keyed per request so each press gets a fresh boundary. It does not retry a
    // failed chunk: React caches a rejected lazy() for good. Recovery is the
    // stale-chunk reload, and on the export path the resume note it reads.
    <ErrorBoundary key={shown.id} fallback={null}>
      <Suspense fallback={null}>
        <ProFlows key={shown.id} request={shown.request} onDone={() => setShown(null)} />
      </Suspense>
    </ErrorBoundary>
  );
});
