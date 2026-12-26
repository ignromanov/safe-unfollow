import { useEffect } from 'react';

import { loadAutoAds } from '@/lib/ads/loader';

/**
 * Loads Google's Auto ads on a page that has no ad unit of ours, once `ready`
 * turns true. There is no cleanup: a loaded script cannot be taken back.
 */
export function useAutoAds(ready: boolean): void {
  useEffect(() => {
    if (ready) loadAutoAds(import.meta.env.VITE_ADSENSE_CLIENT ?? '');
  }, [ready]);
}
