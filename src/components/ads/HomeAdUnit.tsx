import type { ReactElement } from 'react';

import { AdSlot } from '@/components/ads/AdSlot';
import { RemoveAdsLink } from '@/components/pro/RemoveAdsLink';

/** The box itself: low on purpose (see HomeAdSlot). */
export const HOME_AD_MIN_HEIGHT = 100;

/**
 * The home unit's body, in its own chunk. HomePage is in the entry bundle, and a static
 * AdSlot + RemoveAdsLink there cost 31 513 bytes over the entry budget (measured
 * 2026-12-03). HomeAdSlot imports this file only after hydration.
 */
export function HomeAdUnit({ slot }: { slot: string }): ReactElement {
  return (
    <AdSlot
      name="home"
      slot={slot}
      minHeight={HOME_AD_MIN_HEIGHT}
      className="mt-3"
      footer={<RemoveAdsLink slot={slot} />}
    />
  );
}
