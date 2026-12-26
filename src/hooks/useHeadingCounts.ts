import type { BadgeKey } from '@/core/types';
import type { ReadyMadeCounts, ReadyMadeId } from '@/lib/results/ready-made';
import { openListOf } from '@/lib/results/open-list';
import { resultKeyOf } from '@/lib/stats/filter-session';
import { useState } from 'react';

interface Options {
  filters: Set<BadgeKey>;
  /** `null`: not known. */
  counts: Record<BadgeKey, number> | null;
  /** The open part of the open list, and the sizes on the buttons. */
  readyMade: ReadyMadeId | null;
  readyMadeCounts: ReadyMadeCounts | null;
  totalCount: number;
  query: string;
  /** Rows of the list on screen, marked ones included. */
  shown: number;
  /** `shown` is the answer for these filters and this query. */
  settled: boolean;
  failed: boolean;
}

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

/** One list or a part of it: its size is known before its rows. `null`: filters are combined. */
function countOfOne({
  filters,
  counts,
  readyMade,
  readyMadeCounts,
  totalCount,
}: Pick<Options, 'filters' | 'counts' | 'readyMade' | 'readyMadeCounts' | 'totalCount'>) {
  if (readyMade !== null) return { filterCount: 1, count: readyMadeCounts?.[readyMade] ?? null };
  const openList = openListOf(filters);
  if (openList === null) return null;
  if (openList === 'all') return { filterCount: 0, count: totalCount };
  return { filterCount: 1, count: counts?.[openList] ?? null };
}

/**
 * The numbers of the heading. A single list takes its size from the counts, so it is known before
 * the rows are. A combination has no stored count and takes it from its settled list; while the
 * next combination is computed the heading keeps the last one whole, its number of filters too.
 */
export function useHeadingCounts({
  filters,
  counts,
  readyMade,
  readyMadeCounts,
  totalCount,
  query,
  shown,
  settled,
  failed,
}: Options): { filterCount: number; count: number | null; matches: number | null } {
  const combination = resultKeyOf(filters, '', readyMade);
  const searching = query.trim() !== '';
  const [held, setHeld] = useState<Settled | null>(null);
  const last = settled
    ? hold(held, { combination, filterCount: filters.size, shown, searching })
    : held;
  if (last !== held) setHeld(last);

  const matches = searching && !failed && last?.combination === combination ? last.matches : null;
  const single = countOfOne({ filters, counts, readyMade, readyMadeCounts, totalCount });
  if (single) return { ...single, matches };

  const combined = !failed && last !== null && last.filterCount > 1 ? last : null;
  return {
    filterCount: combined?.filterCount ?? filters.size,
    count: combined?.size ?? null,
    matches,
  };
}
