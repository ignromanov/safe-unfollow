import { Suspense, lazy, useSyncExternalStore } from 'react';

import { isProLapsed, subscribeUnlock } from '@/lib/export/unlock';

// Only a browser whose license ended ever draws it, so it stays out of the entry.
const ProLapsedBanner = lazy(() =>
  import('./ProLapsedBanner').then(module => ({ default: module.ProLapsedBanner }))
);

const getServerSnapshot = (): boolean => false;

/** Entry-chunk side of the lapsed banner: a flag read, nothing else. */
export function ProLapsedBannerMount() {
  const isLapsed = useSyncExternalStore(subscribeUnlock, isProLapsed, getServerSnapshot);
  if (!isLapsed) return null;
  return (
    <Suspense fallback={null}>
      <ProLapsedBanner />
    </Suspense>
  );
}
