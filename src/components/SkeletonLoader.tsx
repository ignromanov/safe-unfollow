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
 * One AccountItem row, same box: py-4 + a 52px text column on mobile (84), py-6 + 64 on desktop
 * (112), +20 for the date line — the figures `estimateRowHeight` (account-row-geometry.ts) uses.
 */
export function AccountRowSkeleton({ reserveDateLine = false }: { reserveDateLine?: boolean }) {
  return (
    <div
      data-testid="account-row-skeleton"
      className="flex items-center px-5 md:px-8 py-4 md:py-6 border-b border-border last:border-0"
    >
      <div className="flex items-center gap-4 md:gap-6 min-w-0 flex-grow">
        <Skeleton className="w-11 h-11 md:w-16 md:h-16 shrink-0 rounded-2xl" />
        <div className="min-w-0 flex-grow">
          {/* the handle: text-base / text-2xl at leading-tight, then mb-1.5 / mb-2 */}
          <Skeleton className="h-5 md:h-[1.875rem] w-32 md:w-48 mb-1.5 md:mb-2" />
          {/* the badge row: 22px pills plus pb-1 */}
          <div className="flex gap-1.5 md:gap-2 pb-1">
            <Skeleton className="h-[22px] w-16 rounded-lg" />
            <Skeleton className="h-[22px] w-20 rounded-lg" />
          </div>
          {reserveDateLine && <Skeleton className="mt-1 h-4 w-40" />}
        </div>
      </div>
    </div>
  );
}

/** FilterChips' count pill: `px-2 py-0.5 text-xs`, a 20px box. */
export function CountPillSkeleton() {
  return <Skeleton data-testid="count-pill-skeleton" className="h-5 w-8 rounded-lg" />;
}

/** The `text-sm` "Showing …" state line, a 20px line. */
export function CountLineSkeleton() {
  return <Skeleton data-testid="count-line-skeleton" className="h-5 w-48" />;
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
    <div className="space-y-3" data-testid="account-list-skeleton">
      <Skeleton className="h-5 w-32" />
      <div className="bg-card rounded-4xl border border-border shadow-sm overflow-hidden">
        {Array.from({ length: count }).map((_, i) => (
          <AccountRowSkeleton key={i} />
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
