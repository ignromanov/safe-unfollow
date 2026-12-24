import type { ListId } from '@/components/results/list-visuals';
import type { BadgeKey } from '@/core/types';

/** The list on screen, or `null` when several filters are combined and it is none of them. */
export function openListOf(filters: ReadonlySet<BadgeKey>): ListId | null {
  if (filters.size > 1) return null;
  const [only] = filters;
  return only ?? 'all';
}
