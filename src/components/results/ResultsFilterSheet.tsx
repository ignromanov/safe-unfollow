import { useTranslation } from 'react-i18next';
import { FilterChips } from '@/components/FilterChips';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import type { BadgeKey, RelationshipSkew } from '@/core/types';
import type { CountsStatus, ListStatus } from '@/hooks/useAccountFiltering';
import type { UseCleanupQueueResult } from '@/hooks/useCleanupQueue';
import { combinationOf } from '@/lib/stats/filter-session';
import { ResultsMarkFilterChips } from './ResultsCleanupOverlay';

/** "Combine filters": every badge and the reader's marks, starting from what is open now. */
export function ResultsFilterSheet({
  open,
  onOpenChange,
  returnFocusTo,
  filters,
  onFiltersChange,
  filterCounts,
  countsStatus,
  candidateCounts,
  candidateCountsFor,
  listStatus,
  truncated,
  cleanupEnabled,
  cleanup,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Id of the control that led here: the sheet has no Radix trigger to return to. */
  returnFocusTo: () => string;
  filters: Set<BadgeKey>;
  onFiltersChange: (filters: Set<BadgeKey>) => void;
  filterCounts: Record<BadgeKey, number>;
  countsStatus: CountsStatus;
  candidateCounts: Record<BadgeKey, number> | null;
  candidateCountsFor: string | null;
  listStatus: ListStatus;
  truncated: RelationshipSkew;
  cleanupEnabled: boolean;
  cleanup: UseCleanupQueueResult;
}) {
  const { t } = useTranslation('results');
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title={t('filters.title')}
        onCloseAutoFocus={event => {
          event.preventDefault();
          document.getElementById(returnFocusTo())?.focus();
        }}
      >
        <FilterChips
          selectedFilters={filters}
          onFiltersChange={onFiltersChange}
          filterCounts={filterCounts}
          candidateCounts={candidateCounts}
          // The contextual counts arrive after the toggle. Not pending in error: an engine that is
          // down will not send them, and a skeleton that never resolves claims progress.
          candidateCountsPending={
            listStatus !== 'error' && candidateCountsFor !== combinationOf(filters)
          }
          countsLoading={countsStatus === 'loading'}
          countsUnavailable={countsStatus === 'error'}
          truncatedRelationshipFile={truncated}
        />
        <ResultsMarkFilterChips enabled={cleanupEnabled} cleanup={cleanup} />
      </SheetContent>
    </Sheet>
  );
}
