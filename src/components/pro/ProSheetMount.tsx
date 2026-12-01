import { Suspense, lazy, memo, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { loadProFlows } from '@/lib/pro/pro-flows-loader';
import {
  registerProSheetOpener,
  reportProSheetFailed,
  type ProSheetRequest,
} from '@/lib/pro/pro-sheet-opener';
import { isStaleChunkReloadPending } from '@/lib/stale-chunk-recovery';

// One import() for the sheet, the status dialog and key entry: each dynamic import
// from the entry chunk also writes its dependency list into it.
const ProFlows = lazy(() => loadProFlows().then(module => ({ default: module.ProFlows })));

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
    <ErrorBoundary key={shown.id} fallback={<ProFlowsFailed request={shown.request} />}>
      <Suspense fallback={<ProFlowsLoading />}>
        <ProFlows key={shown.id} request={shown.request} onDone={() => setShown(null)} />
      </Suspense>
    </ErrorBoundary>
  );
});

/**
 * While the Pro chunk loads (0.5–3s on a slow phone): the header chip loops and the
 * pointer says progress, so a tap on Pro, Remove ads or Renew is seen to have landed.
 */
function ProFlowsLoading(): null {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('su-pro-loading');
    return () => root.classList.remove('su-pro-loading');
  }, []);
  return null;
}

/**
 * The Pro chunk did not load. Silent while the stale-chunk reload is on its way; the
 * export path says it under its own button (it listens), every other way in gets a
 * short notice that fades by itself.
 */
function ProFlowsFailed({ request }: { request: ProSheetRequest }) {
  const { t } = useTranslation('common');
  const reloading = isStaleChunkReloadPending();
  useEffect(() => {
    if (!reloading) reportProSheetFailed(request);
  }, [reloading, request]);

  if (reloading || (request.kind === 'sheet' && request.source === 'export')) return null;
  return (
    <p
      role="alert"
      className="pro-toast fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-[90] mx-auto max-w-sm rounded-2xl bg-foreground px-4 py-3 text-center text-sm text-background shadow-lg"
    >
      {t('pro.loadFailed')}
    </p>
  );
}
