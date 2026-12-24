import type { BadgeKey } from '@/core/types';
import { openListOf } from '@/lib/results/open-list';
import { combinationOf } from '@/lib/stats/filter-session';
import { useState } from 'react';

/** What the last settled list showed. A list still being computed never lends its number. */
interface Settled {
  combination: string;
  filterCount: number;
  /** Size without a search; `null` when this combination was only ever seen with one. */
  size: number | null;
  matches: number | null;
}

/** What to hold once a list has settled; the held object itself when nothing changed. */
function hold(
  held: Settled | null,
  now: { combination: string; filterCount: number; shown: number; searching: boolean }
): Settled {
  const { combination, filterCount, shown, searching } = now;
  const same = held?.combination === combination ? held : null;
  const size = searching ? (same?.size ?? null) : shown;
  const matches = searching ? shown : null;
  if (same && same.size === size && same.matches === matches) return same;
  return { combination, filterCount, size, matches };
}

/**
 * The numbers of the heading. A single list takes its size from the counts, so it is known before
 * the rows are. A combination has no stored count and takes it from its settled list; while the
 * next combination is computed the heading keeps the last one whole, its number of filters too.
 */
export function useHeadingCounts({
  filters,
  counts,
  totalCount,
  query,
  shown,
  settled,
  failed,
}: {
  filters: Set<BadgeKey>;
  /** `null`: not known. */
  counts: Record<BadgeKey, number> | null;
  totalCount: number;
  query: string;
  /** Rows of the list on screen, marked ones included. */
  shown: number;
  /** `shown` is the answer for these filters and this query. */
  settled: boolean;
  failed: boolean;
}): { filterCount: number; count: number | null; matches: number | null } {
  const combination = combinationOf(filters);
  const searching = query.trim() !== '';
  const [held, setHeld] = useState<Settled | null>(null);
  const last = settled
    ? hold(held, { combination, filterCount: filters.size, shown, searching })
    : held;
  if (last !== held) setHeld(last);

  const matches = searching && !failed && last?.combination === combination ? last.matches : null;
  const openList = openListOf(filters);
  if (openList === 'all') return { filterCount: 0, count: totalCount, matches };
  if (openList !== null) return { filterCount: 1, count: counts?.[openList] ?? null, matches };

  const combined = !failed && last !== null && last.filterCount > 1 ? last : null;
  return {
    filterCount: combined?.filterCount ?? filters.size,
    count: combined?.size ?? null,
    matches,
  };
}
