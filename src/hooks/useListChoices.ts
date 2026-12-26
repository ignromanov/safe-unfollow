import type { ListId } from '@/components/results/list-visuals';
import type { BadgeKey } from '@/core/types';
import { analytics } from '@/lib/analytics';
import { openListOf } from '@/lib/results/open-list';
import { recordClearAll, recordToggle } from '@/lib/stats/filter-session';

/** Every way the reader changes what is open, outside the filter sheet, and what each reports. */
export function useListChoices({
  filters,
  setFilters,
  setQuery,
  trackAction,
  landOnHeading,
}: {
  filters: Set<BadgeKey>;
  /** `useResultsSelection`: runs the record only when the choice is taken. */
  setFilters: (next: Set<BadgeKey>, record?: () => void) => void;
  setQuery: (query: string) => void;
  trackAction: () => void;
  /** Where the focus goes when the pressed control disappears with the change. */
  landOnHeading: (list: ListId) => void;
}) {
  /** The rail, the sheet and the sidebar. The list replaces the selection and drops the search. */
  const chooseList = (list: ListId) => {
    if (list === openListOf(filters)) return;
    const next = new Set<BadgeKey>(list === 'all' ? [] : [list]);
    setFilters(next, () =>
      list === 'all'
        ? recordClearAll('list')
        : recordToggle(list, 'enable', next, 'list', new Set([...filters].filter(b => b !== list)))
    );
    setQuery('');
    trackAction();
  };

  const removeFilter = (badge: BadgeKey) => {
    const next = new Set(filters);
    next.delete(badge);
    setFilters(next, () => recordToggle(badge, 'disable', next, 'chip'));
    trackAction();
    // With one filter left the row of chips is gone; before that it keeps the focus itself.
    const left = openListOf(next);
    if (left !== null) landOnHeading(left);
  };

  /** The empty list's reset, the one `filter_clear_all` control. It empties the search too. */
  const resetAll = () => {
    setFilters(new Set(), () => {
      analytics.filterClearAll(filters.size);
      recordClearAll('list');
    });
    setQuery('');
    trackAction();
    landOnHeading('all');
  };

  /** An empty search's offer: the same query over everyone. */
  const searchWholeFile = () => {
    setFilters(new Set(), () => recordClearAll('search_empty'));
    trackAction();
    landOnHeading('all');
  };

  return { chooseList, removeFilter, resetAll, searchWholeFile };
}
