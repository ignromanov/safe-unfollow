import type { BadgeKey } from '@/core/types';
import type { CountsStatus } from '@/hooks/useAccountFiltering';

import { RescuePlanBanner } from '../RescuePlanBanner';

interface ResultsRescueBannerProps {
  /** RESCUE_PLAN_BANNER_ENABLED, passed in so the gate below is testable with the flag on. */
  enabled: boolean;
  isSample: boolean;
  countsStatus: CountsStatus;
  filterCounts: Record<BadgeKey, number>;
  totalCount: number;
}

/**
 * The banner reads `unfollowed` from `filterCounts`, and `{}` before the read reads as
 * "nobody unfollowed you" — so it waits for counts that are the answer.
 */
export function ResultsRescueBanner({
  enabled,
  isSample,
  countsStatus,
  filterCounts,
  totalCount,
}: ResultsRescueBannerProps) {
  if (!enabled || isSample || countsStatus !== 'ready') return null;
  return (
    <RescuePlanBanner
      filterCounts={filterCounts}
      totalCount={totalCount}
      className="lg:order-first lg:col-span-2"
    />
  );
}
