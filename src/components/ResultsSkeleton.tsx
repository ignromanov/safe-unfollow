import { Download } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { ACTION_CLASS } from './results/action-class';
import {
  LOADING_ROWS,
  RAIL_ITEM,
  RAIL_NAME,
  READY_MADE_ROW,
  RESULTS_FIELD_HEIGHT,
  RESULTS_PAGE,
  RESULTS_SEARCH,
} from './results/layout-class';
import { ACCOUNT_LISTS, MAIN_LISTS } from './results/list-visuals';
import { ResultsFrame, type ResultsFrameProps } from './results/ResultsFrame';
import { useListEntry } from './results/use-list-entry';
import { AccountListSkeleton } from './SkeletonLoader';
import { buttonVariants } from './ui/button';
import { Skeleton } from './ui/skeleton';

/** One rail item: the circle, then a bar for each line the real name takes in this language. */
function RailItemSkeleton({ name, strong = false }: { name: string; strong?: boolean }) {
  return (
    <div data-testid="rail-item-skeleton" className={RAIL_ITEM}>
      <Skeleton className="mt-[3px] mb-[13px] size-[54px] rounded-full" />
      <div aria-hidden="true" className="relative w-full overflow-hidden">
        <div className={cn(RAIL_NAME, 'invisible', strong && 'font-[650]')}>{name}</div>
        {/* As many as a name may have lines; the name's height cuts off the rest. */}
        <Skeleton className="absolute inset-x-0 top-0 mx-auto h-2.5 w-14" />
        <Skeleton className="absolute inset-x-0 top-[15px] mx-auto h-2.5 w-10" />
        <Skeleton className="absolute inset-x-0 top-[30px] mx-auto h-2.5 w-14" />
      </div>
    </div>
  );
}

function RailSkeleton() {
  const { t } = useTranslation('results');
  const entry = useListEntry({ counts: null, totalCount: 0, truncated: 'not-applicable' });
  return (
    <div className="-ms-4 mb-3 flex items-start overflow-hidden">
      <div className="flex min-w-0 flex-1 gap-1 overflow-hidden py-1 ps-3">
        {/* The first list is the one the page opens on, and the open name is bolder. */}
        {MAIN_LISTS.map((list, i) => (
          <RailItemSkeleton key={list} name={entry(list).name} strong={i === 0} />
        ))}
      </div>
      <div className="pt-1">
        <RailItemSkeleton name={t('lists.allLists')} strong />
      </div>
    </div>
  );
}

/** A button's box, taken from its real text: a label that wraps makes the row higher. */
function ActionSkeleton({
  variant,
  children,
}: {
  variant: 'default' | 'outline';
  children: ReactNode;
}) {
  return (
    <div aria-hidden="true" className="relative flex">
      <span className={cn(buttonVariants({ variant }), ACTION_CLASS, 'invisible w-full')}>
        {children}
      </span>
      <Skeleton className="absolute inset-0 rounded-2xl" />
    </div>
  );
}

function ActionsSkeleton() {
  const { t } = useTranslation('results');
  return (
    <div data-testid="actions-skeleton" className="grid auto-cols-fr grid-flow-col gap-2 lg:flex">
      <ActionSkeleton variant="default">{t('cleanup.start.open')}</ActionSkeleton>
      <ActionSkeleton variant="outline">
        <Download size={18} />
        {t('export.trigger')}
      </ActionSkeleton>
    </div>
  );
}

/** The buttons under the heading: most exports have some for the list the page opens on. */
function ReadyMadeSkeleton() {
  return (
    <div data-testid="ready-made-skeleton" className={READY_MADE_ROW}>
      <Skeleton className="h-[38px] w-36 flex-none rounded-full" />
      <Skeleton className="h-[38px] w-36 flex-none rounded-full" />
      <Skeleton className="h-[38px] w-36 flex-none rounded-full" />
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

function skeletonSlots(isSample: boolean): ResultsFrameProps {
  return {
    testId: 'results-columns-skeleton',
    sidebar: <SidebarSkeleton />,
    rail: <RailSkeleton />,
    // One heading line: 25px and 36px at 1.25
    heading: <Skeleton className="h-[31.25px] w-64 lg:h-[45px] lg:w-96" />,
    // The sample's follows all fall within a few weeks, so none of the lists has anyone in it.
    belowHeading: !isSample && <ReadyMadeSkeleton />,
    // The sample has nothing to clean up and nothing to export.
    actions: !isSample && <ActionsSkeleton />,
    children: (
      <>
        <div className={RESULTS_SEARCH}>
          <div className="flex items-center gap-2">
            <Skeleton className={cn('flex-grow rounded-2xl', RESULTS_FIELD_HEIGHT)} />
            <Skeleton className={cn('w-24 shrink-0 rounded-2xl', RESULTS_FIELD_HEIGHT)} />
          </div>
        </div>
        <div>
          <AccountListSkeleton count={LOADING_ROWS} />
        </div>
      </>
    ),
  };
}

/**
 * Everything under the notices: the skeleton until it is known which list is open, then the page.
 * One frame for both, so its live region outlives the swap.
 */
export function ResultsColumns({
  ready,
  isSample,
  ...page
}: ResultsFrameProps & { ready: boolean; isSample: boolean }) {
  return <ResultsFrame {...(ready ? page : skeletonSlots(isSample))} />;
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
 * - **No text to see or hear.** The list names and the two button labels are laid out
 *   invisibly and hidden from assistive technology, only for their height: they wrap
 *   differently in each language. The prerender already has them in the page's language.
 * - **The same boxes as `AccountListSection`.** Rail, heading, ready-made lists, two buttons, search row,
 *   list;
 *   from `lg` the sidebar instead of the rail. The boxes both draw come from
 *   `results/layout-class.ts`; the sizes inside them track the real components. jsdom computes
 *   no layout, so no test can prove the heights match — that is a device check, not a unit test.
 */
export function ResultsSkeleton({ isSample = false }: { isSample?: boolean }) {
  return (
    <div role="status" aria-busy="true" data-testid="results-skeleton" className={RESULTS_PAGE}>
      {/* The sample's banner: three lines of text on a phone, one from `sm`. */}
      {isSample && <Skeleton className="mb-4 h-[108px] rounded-lg sm:h-[68px]" />}
      <ResultsFrame {...skeletonSlots(isSample)} />
    </div>
  );
}
