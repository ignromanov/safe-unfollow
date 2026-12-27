import type { ListId } from '@/components/results/list-visuals';
import type { BadgeKey } from '@/core/types';
import { analytics } from '@/lib/analytics';
import { openListOf } from '@/lib/results/open-list';
import { readyMadeList, type ReadyMadeId } from '@/lib/results/ready-made';
import { recordClearAll, recordReadyMade, recordToggle } from '@/lib/stats/filter-session';

/** Every way the reader changes what is open, outside the filter sheet, and what each reports. */
export function useListChoices({
  filters,
  readyMade,
  setFilters,
  openReadyMade,
  setQuery,
  trackAction,
  landOnHeading,
}: {
  filters: Set<BadgeKey>;
  /** The open part of the open list. */
  readyMade: ReadyMadeId | null;
  /** `useReadyMadeSelection`, as the next one: runs the record only when the choice is taken. */
  setFilters: (next: Set<BadgeKey>, record?: () => void) => void;
  openReadyMade: (id: ReadyMadeId, record?: () => void) => void;
  setQuery: (query: string) => void;
  trackAction: () => void;
  /** Where the focus goes when the pressed control disappears with the change. */
  landOnHeading: (list: ListId) => void;
}) {
  /** From a part back to the whole list. The search stays: it is still the same list. */
  const closeReadyMade = (id: ReadyMadeId, source: 'ready_made' | 'list') => {
    setFilters(filters, () => recordReadyMade(id, 'disable', readyMadeList(id).parent, source));
    trackAction();
  };

  /** A button under the heading, where a second press closes the list, or a row of the menu. */
  const chooseReadyMade = (id: ReadyMadeId, source: 'ready_made' | 'list') => {
    if (id === readyMade) {
      if (source === 'ready_made') closeReadyMade(id, source);
      return;
    }
    const { parent } = readyMadeList(id);
    const replaced = new Set([...filters].filter(badge => badge !== parent));
    openReadyMade(id, () => recordReadyMade(id, 'enable', parent, source, replaced));
    if (openListOf(filters) !== parent) setQuery('');
    trackAction();
  };

  /** The rail, the sheet and the sidebar. The list replaces the selection and drops the search. */
  const chooseList = (list: ListId) => {
    if (list === openListOf(filters)) {
      if (readyMade !== null) closeReadyMade(readyMade, 'list');
      return;
    }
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

  return { chooseList, chooseReadyMade, removeFilter, resetAll, searchWholeFile };
}
