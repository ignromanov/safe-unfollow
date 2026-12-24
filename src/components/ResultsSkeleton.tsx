import { cn } from '@/lib/utils';
import {
  LOADING_ROWS,
  RESULTS_COLUMNS,
  RESULTS_FIELD_HEIGHT,
  RESULTS_PAGE,
  RESULTS_RAIL,
  RESULTS_SEARCH,
  RESULTS_SIDEBAR,
  RESULTS_TOP,
} from './results/layout-class';
import { ACCOUNT_LISTS, MAIN_LISTS } from './results/list-visuals';
import { AccountListSkeleton } from './SkeletonLoader';
import { Skeleton } from './ui/skeleton';

/** One rail item: the circle, then a name of two lines, which is what most languages take. */
function RailItemSkeleton() {
  return (
    <div data-testid="rail-item-skeleton" className="flex w-[78px] flex-none flex-col items-center">
      <Skeleton className="mt-[3px] mb-[13px] size-[54px] rounded-full" />
      <Skeleton className="mb-[5px] h-2.5 w-14" />
      <Skeleton className="mb-[5px] h-2.5 w-10" />
    </div>
  );
}

function RailSkeleton() {
  return (
    <div className="-ms-4 mb-3 flex items-start overflow-hidden">
      <div className="flex min-w-0 flex-1 gap-1 overflow-hidden py-1 ps-3">
        {MAIN_LISTS.map(list => (
          <RailItemSkeleton key={list} />
        ))}
      </div>
      <div className="pt-1">
        <RailItemSkeleton />
      </div>
    </div>
  );
}

function SidebarSkeleton() {
  return (
    <>
      <Skeleton className="h-5 w-48" />
      {[MAIN_LISTS, ACCOUNT_LISTS].map(lists => (
        <div key={lists[0]}>
          <Skeleton className="mt-5 mb-2 h-5 w-24" />
          {lists.map(list => (
            <div key={list} className="flex h-11 items-center gap-3 px-2">
              <Skeleton className="size-[34px] rounded-[11px]" />
              <Skeleton className="h-4 w-36" />
            </div>
          ))}
        </div>
      ))}
      <Skeleton className="mt-4 h-11 w-full rounded-2xl" />
    </>
  );
}

/** Everything under the notices: what the page shows until it is known which list is open. */
export function ResultsColumnsSkeleton({ isSample = false }: { isSample?: boolean }) {
  return (
    <div data-testid="results-columns-skeleton" className={RESULTS_COLUMNS}>
      <div className={RESULTS_SIDEBAR}>
        <SidebarSkeleton />
      </div>
      <div className="flex min-w-0 flex-col">
        <div className={RESULTS_RAIL}>
          <RailSkeleton />
        </div>
        <div className={RESULTS_TOP}>
          {/* One heading line: 25px and 36px at 1.25 */}
          <Skeleton className="h-[31px] w-64 lg:h-[45px] lg:w-96" />
          {/* The sample has nothing to clean up and nothing to export. */}
          {!isSample && (
            <div data-testid="actions-skeleton" className="grid grid-cols-2 gap-2 lg:flex">
              <Skeleton className="h-11 rounded-2xl lg:w-32" />
              <Skeleton className="h-11 rounded-2xl lg:w-28" />
            </div>
          )}
        </div>
        <div className={RESULTS_SEARCH}>
          <div className="flex items-center gap-2">
            <Skeleton className={cn('flex-grow rounded-2xl', RESULTS_FIELD_HEIGHT)} />
            <Skeleton className={cn('w-24 shrink-0 rounded-2xl', RESULTS_FIELD_HEIGHT)} />
          </div>
        </div>
        <div>
          <AccountListSkeleton count={LOADING_ROWS} />
        </div>
      </div>
    </div>
  );
}

/**
 * What `/results` shows before it knows whether there is anything to show.
 *
 * `/results` is prerendered (`dist/results.html` plus one per locale), and that document is
 * on screen for the entire JS load window. Until GH#44 the no-data branch emitted the Hero,
 * so the prerendered document *was* the marketing landing page and a returning visitor spent
 * that window reading an advertisement for the product they were already using.
 *
 * Two properties are load-bearing, and both are asserted in `ResultsSkeleton.test.tsx`:
 *
 * - **No text.** The document is built once per language; a translated string here would
 *   make ten documents that differ and would put i18n on the path of the one render that
 *   cannot wait for it.
 * - **The same boxes as `AccountListSection`.** Rail, heading, two buttons, search row, list;
 *   from `lg` the sidebar instead of the rail. The boxes both draw come from
 *   `results/layout-class.ts`; the sizes inside them track the real components. jsdom computes
 *   no layout, so no test can prove the heights match — that is a device check, not a unit test.
 */
export function ResultsSkeleton({ isSample = false }: { isSample?: boolean }) {
  return (
    <div role="status" aria-busy="true" data-testid="results-skeleton" className={RESULTS_PAGE}>
      {/* The sample's banner: three lines of text on a phone, one from `sm`. */}
      {isSample && <Skeleton className="mb-4 h-[108px] rounded-lg sm:h-[68px]" />}
      <ResultsColumnsSkeleton isSample={isSample} />
    </div>
  );
}
