import type { ReactElement } from 'react';

import { AdSlot } from '@/components/ads/AdSlot';
import { RemoveAdsLink } from '@/components/pro/RemoveAdsLink';
import { isExportFeatureEnabled } from '@/lib/export/unlock';

/** The ad unit's own box — AdSlot's default, stated so the reservation below can use it. */
const AD_MIN_HEIGHT = 280;

/**
 * What the slot holds open before the ad mounts: the ad box, its label line
 * and margin (~20px), and the `mt-3` the unit opens with.
 */
const RESERVED_HEIGHT = AD_MIN_HEIGHT + 32;

/** The "Remove ads" link inside the slot: its 4px outer margin (`mt-1`) and 44px touch target (`min-h-11`). */
const REMOVE_ADS_HEIGHT = 48;

/**
 * The AdSense unit in the `/upload` body, where the NordVPN block was
 * (operator ruling 2026-10-21: 0 conversions on 509 clicks, $0 ever).
 *
 * `AdSlot` renders nothing until hydration, so on its own it would arrive into
 * the prerendered page and push the tips and the guide down by its full height.
 * This wrapper is what the prerendered HTML carries instead: an empty box of
 * the unit's height. Whether to reserve it depends only on build-time
 * constants, so prerender and hydration agree. With the unit unconfigured
 * nothing is reserved and nothing renders.
 */
export function UploadAdSlot(): ReactElement | null {
  const slot = import.meta.env.VITE_ADSENSE_SLOT_UPLOAD;
  if (!import.meta.env.VITE_ADSENSE_CLIENT || !slot) return null;

  // The link is inside the slot, so it arrives with the unit after hydration; the
  // reserve holds its height too, or it would push the tips down (CLS). Whether it
  // renders is the same build-time constant RemoveAdsLink reads.
  const reserved = RESERVED_HEIGHT + (isExportFeatureEnabled() ? REMOVE_ADS_HEIGHT : 0);
  return (
    <div data-upload-ad-reserve="" style={{ minHeight: reserved }}>
      <AdSlot
        name="upload"
        slot={slot}
        minHeight={AD_MIN_HEIGHT}
        className="mt-3"
        footer={<RemoveAdsLink slot={slot} />}
      />
    </div>
  );
}
