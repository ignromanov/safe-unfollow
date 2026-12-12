import { useEffect, useState, type ComponentType, type ReactElement } from 'react';

import { isExportFeatureEnabled } from '@/lib/export/unlock';

/**
 * The ad box, the same height as the /upload and /results units. It started at 100px and
 * filled 37% of its requests on its first day (2026-12-03), against 73% for the 280px
 * /upload unit: a 100px box excludes the 300x250 demand. An unfilled unit collapses
 * (styles.css), so the height costs space only when an ad is there to fill it.
 * Kept equal to HOME_AD_MIN_HEIGHT in HomeAdUnit, which this file must not import
 * statically (that would pull the unit back into the entry chunk).
 */
const AD_MIN_HEIGHT = 280;

/** The box plus its label line and margin (~20px) and the `mt-3` the unit opens with. */
const RESERVED_HEIGHT = AD_MIN_HEIGHT + 32;

/** The "Remove ads" link inside the slot: 4px outer margin (`mt-1`) and 44px touch target. */
const REMOVE_ADS_HEIGHT = 48;

type HomeAdUnitComponent = ComponentType<{ slot: string }>;

/** Idle where the browser has it; Safari does not, so a macrotask after hydration there. */
function whenIdle(run: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(run, { timeout: 3000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(run, 1);
  return () => window.clearTimeout(id);
}

/**
 * The AdSense unit on the landing page, between the hero's feature cards and the HowTo
 * section. Operator's test from 2026-12-03; sizing and revert reads in
 * .claude/analytics/2026-12-03-homepage-views-and-ad-sizing.md.
 *
 * Like every unit, this one is also the ignition: when it nears the viewport it loads
 * adsbygoogle.js, and Google's Auto ads may then serve on this page too.
 *
 * What prerenders is an empty box of the unit's height. The unit's code is fetched after
 * hydration, so it is not in the entry chunk and server and client agree on first render.
 * Whether to reserve depends only on build-time constants.
 */
export function HomeAdSlot(): ReactElement | null {
  const slot = import.meta.env.VITE_ADSENSE_SLOT_HOME;
  const configured = Boolean(import.meta.env.VITE_ADSENSE_CLIENT && slot);
  const [Unit, setUnit] = useState<HomeAdUnitComponent | null>(null);

  useEffect(() => {
    if (!configured) return;
    let live = true;
    const cancel = whenIdle(() => {
      import('@/components/ads/HomeAdUnit')
        .then(m => {
          if (live) setUnit(() => m.HomeAdUnit);
        })
        .catch(() => {
          // Ads must never break the page.
        });
    });
    return () => {
      live = false;
      cancel();
    };
  }, [configured]);

  if (!configured || !slot) return null;

  const reserved = RESERVED_HEIGHT + (isExportFeatureEnabled() ? REMOVE_ADS_HEIGHT : 0);
  return (
    <div
      data-home-ad-reserve=""
      className="mx-auto w-full max-w-6xl px-4"
      style={{ minHeight: reserved }}
    >
      {Unit && <Unit slot={slot} />}
    </div>
  );
}
