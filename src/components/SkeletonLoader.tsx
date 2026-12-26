import { cn } from '@/lib/utils';
import { ROW_GAP, ROW_HAIRLINE, ROW_PADDING, ROW_TILE } from './account-row-geometry';
import { LIST_CARD } from './results/layout-class';
import { Skeleton } from './ui/skeleton';

/*
 * Placeholders for data that has not arrived, each sized to the real element it stands in for,
 * so nothing shifts when the answer replaces it. All are built from the one Skeleton primitive
 * and so share its wave. Sizes are copied from the real components' classes; jsdom computes no
 * layout, so keeping them in step is a device check, not a unit test.
 */

/** StatCard's number: `text-xl md:text-3xl leading-none` is a 20px / 30px line. */
export function StatValueSkeleton() {
  return <Skeleton data-testid="stat-value-skeleton" className="h-5 md:h-[1.875rem] w-16" />;
}

/**
 * One AccountItem row without labels: the same padding and tile, a 22 / 24px name over a 20px
 * second line — the box `estimateRowHeight` (account-row-geometry.ts) states.
 */
export function AccountRowSkeleton({ first = false }: { first?: boolean }) {
  return (
    <div
      data-testid="account-row-skeleton"
      className={cn('flex items-center', ROW_PADDING, ROW_GAP, !first && ROW_HAIRLINE)}
    >
      <Skeleton className={ROW_TILE} />
      <div className="min-w-0 flex-1">
        <Skeleton className="h-[22px] w-32 md:h-6 md:w-40" />
        <Skeleton className="mt-0.5 h-5 w-44" />
      </div>
    </div>
  );
}

/** FilterChips' count pill: `px-2 py-0.5 text-xs`, a 20px box. */
export function CountPillSkeleton() {
  return <Skeleton data-testid="count-pill-skeleton" className="h-5 w-8 rounded-lg" />;
}

/**
 * The filter sheet's option grid while the all-time counts load: FilterChips hides an option
 * whose count is 0, so with no counts yet it would list all eleven under "empty categories".
 * Two rows of FilterChips' 85px options per group heading.
 */
export function FilterOptionsSkeleton() {
  return (
    <div data-testid="filter-options-skeleton" className="space-y-6">
      {Array.from({ length: 2 }).map((_, group) => (
        <div key={group}>
          <Skeleton className="mb-3 h-4 w-28" />
          <div className="grid grid-cols-2 gap-2.5">
            {Array.from({ length: 4 }).map((__, i) => (
              <Skeleton key={i} className="min-h-[85px] rounded-2xl" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function AccountListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className={LIST_CARD} data-testid="account-list-skeleton">
      <div className="flex-grow overflow-hidden">
        {Array.from({ length: count }).map((_, i) => (
          <AccountRowSkeleton key={i} first={i === 0} />
        ))}
      </div>
    </div>
  );
}

export function FilterChipsSkeleton() {
  return (
    <div className="space-y-3" data-testid="filter-chips-skeleton">
      <Skeleton className="h-5 w-32" />
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 10 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-24 rounded-full" />
        ))}
      </div>
    </div>
  );
}
