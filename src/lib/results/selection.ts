import type { BadgeKey } from '@/core/types';
import type { CountsStatus } from '@/hooks/useBadgeCounts';

export const DEFAULT_LIST: BadgeKey = 'notFollowingBack';

export interface ResultsSelection {
  filters: Set<BadgeKey>;
  isDefault: boolean;
  ready: boolean;
}

const DEFAULT_FILTERS = new Set<BadgeKey>([DEFAULT_LIST]);
const EVERYONE = new Set<BadgeKey>();

export function resolveSelection({
  stored,
  acted,
  countsStatus,
  defaultCount,
}: {
  stored: Set<BadgeKey>;
  acted: boolean;
  countsStatus: CountsStatus;
  defaultCount: number | undefined;
}): ResultsSelection {
  if (stored.size > 0 || acted) return { filters: stored, isDefault: false, ready: true };

  // Counts are kept from the previous file until new ones arrive, so only a ready zero counts.
  const isEmpty = countsStatus === 'ready' && defaultCount === 0;
  return {
    filters: isEmpty ? EVERYONE : DEFAULT_FILTERS,
    isDefault: true,
    ready: countsStatus !== 'loading',
  };
}
