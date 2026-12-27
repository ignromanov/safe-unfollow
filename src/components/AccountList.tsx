import { useAccountDataSource } from '@/hooks/useAccountDataSource';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Ghost } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { BadgeMap, DateZones } from '@/core/types';
import { normalizeHandle, type CleanupMarkState } from '@/lib/cleanup/marks-db';
import { createFollowDateFormatter } from '@/lib/follow-dates';
import { AccountItem } from './AccountItem';
import { estimateRowHeight } from './account-row-geometry';
import { LIST_CARD, LOADING_ROWS } from './results/layout-class';
import type { ListId } from './results/list-visuals';
import type { ReadyMadeId } from '@/lib/results/ready-made';
import { SkeletonItem } from './SkeletonItem';
import { AccountRowSkeleton } from './SkeletonLoader';
import { Button } from './ui/button';
import { Skeleton } from './ui/skeleton';
import type { ListStatus } from '@/hooks/useAccountFiltering';
import type { ListOrder } from '@/hooks/useListOrder';
import { useDelayedFlag } from '@/hooks/useDelayedFlag';

/**
 * Props for AccountList component
 * Parameterized to support multiple data sources (user data vs sample data)
 */
export interface AccountListProps {
  /** IndexedDB file hash for data lookup */
  fileHash: string;
  /** Total number of accounts in this dataset */
  accountCount: number;
  /** Array of account indices to display (after filtering), or null for "show all" */
  accountIndices: number[] | null;
  /** The order they are in; a new one is read from the top. */
  rowsOrder?: ListOrder;
  /** Whether data has been loaded */
  hasLoadedData: boolean;
  /**
   * Whether `accountIndices` is the answer for the current selection. `loading` draws skeleton
   * rows (`null` indices would otherwise render every account), `refreshing` dims the old rows
   * after 200 ms, `error` shows only a retry panel.
   */
  listStatus: ListStatus;
  /** Re-runs the filter engines; the error panel's one control. */
  onRetry?: () => void;
  /** The list the rows on screen are of; its own badge and those it implies are not repeated in them. */
  openList?: ListId | null;
  /** The part of it they are of. */
  readyMade?: ReadyMadeId | null;
  /** The single applied filter, or undefined when zero or several are applied. */
  activeFilter?: { label: string };
  /** Whether a search query is also narrowing the list. */
  searchActive?: boolean;
  /** Callback to clear all filters */
  onClearFilters?: () => void;
  /**
   * A search that found nothing in the open list: what the rest of the file has to offer.
   * `matches: null` while that is still being counted.
   */
  emptySearch?: { listName: string; matches: number | null; onShowAll: () => void };
  /** V7: Callback to track account click with badges for aggregation */
  onAccountClick?: (badges: string[]) => void;
  /** Callback when a user opens an Instagram profile from the list (arms return-triage) */
  onProfileOpen?: (username: string, badges: BadgeMap, accountIndex?: number) => void;
  /** Optional map of normalized lowercase username -> cleanup mark state when showing marked rows */
  marksByUsername?: ReadonlyMap<string, { readonly state: CleanupMarkState }>;
  /** Callback to undo a cleanup mark on a marked account row */
  onUndoMark?: (username: string) => void;
  /** Normalized usernames just marked into a hidden state, dimmed before they leave the list */
  fadingUsernames?: ReadonlySet<string>;
  /** The control of the bar above the rows (show marked rows); drawing nothing, it takes the bar away */
  headerActions?: ReactNode;
  /** The file's date zones; null when dates cannot be shown. Read by the row renderer. */
  dateZones: DateZones | null;
  /** Called once account rows, not their skeletons, are on screen. */
  onRowsShown?: () => void;
}

/**
 * Reports the first render that draws an account: rows load after the list does. The result says
 * whether the bar has anything to stand on, and stays true from then on: while a fast scroll is
 * ahead of the data, and while rows asked for from the empty card load.
 */
function useRowsShown(
  shown: boolean,
  emptyCard: boolean,
  onRowsShown: (() => void) | undefined
): boolean {
  const [everShown, setEverShown] = useState(false);
  if ((shown || emptyCard) && !everShown) setEverShown(true);
  useEffect(() => {
    if (shown) onRowsShown?.();
  }, [shown, onRowsShown]);
  return shown || everShown;
}

/** Above the rows, and only for a control: the page's heading already names and counts the list. */
function ListBar({ children }: { children: ReactNode }) {
  return (
    <div
      data-slot="list-bar"
      className="flex min-h-14 items-center justify-end gap-3 border-b border-border bg-muted/50 px-5 py-1.5 empty:hidden md:px-8"
    >
      {children}
    </div>
  );
}

/** The card when nothing matches: what emptied the list, and the one way on. */
function EmptyList({
  activeFilter,
  searchActive,
  onClearFilters,
  emptySearch,
  headerActions,
}: Pick<
  AccountListProps,
  'activeFilter' | 'searchActive' | 'onClearFilters' | 'emptySearch' | 'headerActions'
>) {
  const { t } = useTranslation('results');
  // No button until the count is in: the reset button would sit where the offer lands and
  // does something else.
  const search = emptySearch && emptySearch.matches !== 0 ? emptySearch : null;
  const offered = search?.matches ?? null;

  return (
    <div className={LIST_CARD}>
      {/* Marked rows can be the whole filter: the toggle that shows them must outlive the empty state. */}
      <ListBar>{headerActions}</ListBar>
      {/* No h-full here: the card above is capped, not sized, so its height is
          auto and a percentage height has nothing to resolve against. It used
          to resolve against h-[85dvh] and stretch this box to centre the
          message in a tall panel; the cap left the class inert. */}
      <div className="flex flex-col items-center justify-center py-24 text-center px-12">
        <Ghost size={64} className="mb-8 opacity-10" aria-hidden="true" />
        {/*
          Names the filter and claims nothing else. There is no sentence here
          about what the export contains, because no value in scope can carry
          one: `getBadgeStats` seeds every badge with `count: 0` and writes
          them unconditionally (`indexeddb-service.ts:194-254`), so 0 means
          "the file was absent" and "the file was there and you have none"
          indistinguishably. Same shape as GH#21 one level down, where
          `itemCount: 0` cannot separate "empty" from "unreadable".
        */}
        <p className="text-xl md:text-2xl font-display font-bold text-muted-foreground">
          {search
            ? t('empty.searchTitle', { list: search.listName })
            : activeFilter
              ? t('empty.filteredTitle', { filterName: activeFilter.label })
              : t('empty.noUsers')}
        </p>
        {search && offered !== null && (
          <Button
            variant="outline"
            // The label runs to two lines on a phone in several languages.
            className="mt-4 h-auto min-h-11 max-w-full whitespace-normal py-2 text-center sm:h-auto"
            onClick={search.onShowAll}
          >
            {t('empty.showAllMatches', { count: offered })}
          </Button>
        )}
        {!search && onClearFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="mt-4 inline-flex min-h-11 items-center justify-center px-4 text-primary-strong font-semibold text-sm hover:underline cursor-pointer"
          >
            {/*
              The specific label only when it is a true description of the tap.
              This button clears the search box as well as the filters, so
              "Remove <filter> filter" is a promise it does not keep whenever a
              query is active.
            */}
            {activeFilter && !searchActive
              ? t('filters.removeOne', { label: activeFilter.label })
              : t('empty.resetFilters')}
          </button>
        )}
      </div>
    </div>
  );
}

export const AccountList = memo(function AccountList({
  fileHash,
  accountCount,
  accountIndices,
  rowsOrder,
  hasLoadedData,
  listStatus,
  onRetry,
  openList,
  readyMade,
  activeFilter,
  searchActive,
  onClearFilters,
  emptySearch,
  onAccountClick,
  onProfileOpen,
  marksByUsername,
  onUndoMark,
  fadingUsernames,
  headerActions,
  dateZones,
  onRowsShown,
}: AccountListProps) {
  const { t, i18n } = useTranslation('results');
  const { t: tCommon } = useTranslation('common');
  // R1: a refilter that answers within 200 ms changes nothing on screen.
  const veil = useDelayedFlag(listStatus === 'refreshing');
  const parentRef = useRef<HTMLDivElement>(null);

  // Built once per language and once per render, so the memoised rows see stable props on scroll.
  const formatDate = useMemo(() => createFollowDateFormatter(i18n.language), [i18n.language]);

  // Initialize data source for lazy loading (uses passed fileHash, not store)
  const { getAccount } = useAccountDataSource({
    fileHash,
    accountCount,
    // Small slices, many of them: sorted by date, neighbouring rows sit far apart in the file, so
    // each row on screen can need a slice of its own. Too few would throw each other out for ever.
    chunkSize: 50,
    overscan: 200,
  });

  // null = "show all", use accountCount; otherwise use array length
  const displayCount = accountIndices === null ? accountCount : accountIndices.length;

  const getAccountByIndex = useCallback(
    (virtualIndex: number) => {
      // null means "show all" — use raw index directly
      const actualIndex = accountIndices === null ? virtualIndex : accountIndices[virtualIndex];
      if (actualIndex === undefined) return undefined;
      return getAccount(actualIndex);
    },
    [accountIndices, getAccount]
  );

  // Read once: /results is prerendered, so there is no window on the server, and jsdom has no matchMedia.
  const [desktop] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(min-width: 768px)').matches
  );
  const rowEstimate = estimateRowHeight({ desktop });

  // Measured heights are kept under this key, so they have to follow the account to its new place.
  const getItemKey = useCallback(
    (virtualIndex: number) => accountIndices?.[virtualIndex] ?? virtualIndex,
    [accountIndices]
  );

  const virtualizer = useVirtualizer({
    count: displayCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => rowEstimate,
    getItemKey,
    overscan: 10,
  });

  const virtualItems = virtualizer.getVirtualItems();

  const orderOnScreen = useRef(rowsOrder);
  useEffect(() => {
    if (orderOnScreen.current === rowsOrder) return;
    orderOnScreen.current = rowsOrder;
    virtualizer.scrollToOffset(0);
  }, [rowsOrder, virtualizer]);

  const answered = hasLoadedData && listStatus !== 'loading' && listStatus !== 'error';
  const rowsShown = useRowsShown(
    answered && virtualItems.some(item => getAccountByIndex(item.index) !== undefined),
    answered && displayCount === 0,
    onRowsShown
  );

  if (!hasLoadedData) {
    return null;
  }

  if (listStatus === 'loading') {
    return (
      <div className={LIST_CARD}>
        <div role="feed" aria-busy="true" className="flex-grow overflow-hidden">
          {Array.from({ length: LOADING_ROWS }, (_, i) => (
            <AccountRowSkeleton key={i} first={i === 0} />
          ))}
        </div>
      </div>
    );
  }

  if (listStatus === 'error') {
    // Reached only with a filter or a query applied: the full list would be a wrong answer.
    return (
      <div className={LIST_CARD}>
        <div
          role="alert"
          className="flex flex-col items-center justify-center py-20 text-center px-8 md:px-12"
        >
          <Ghost size={56} className="mb-6 opacity-15" aria-hidden="true" />
          <p className="text-lg md:text-xl font-display font-bold text-foreground mb-2">
            {t('list.errorTitle')}
          </p>
          <p className="text-sm text-muted-foreground max-w-sm mb-6 leading-relaxed">
            {t('list.errorHint')}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-11 px-6 rounded-2xl border border-border bg-card text-primary-strong font-semibold text-sm hover:bg-accent hover:border-primary/40 transition-colors cursor-pointer"
          >
            {tCommon('buttons.tryAgain')}
          </button>
        </div>
      </div>
    );
  }

  if (displayCount === 0) {
    return (
      <EmptyList
        activeFilter={activeFilter}
        searchActive={searchActive}
        onClearFilters={onClearFilters}
        emptySearch={emptySearch}
        headerActions={headerActions}
      />
    );
  }

  return (
    <div className={LIST_CARD}>
      {/* With the rows, not before them: coming in alone it would push their skeletons down. The key
          makes the box of the rows a new one too, so what is seen first is already in its place. */}
      <ListBar>{rowsShown && headerActions}</ListBar>
      {/* Virtual List */}
      <div
        key={rowsShown ? 'rows' : 'waiting'}
        ref={parentRef}
        className="flex-grow overflow-auto custom-scrollbar overscroll-contain"
        role="feed"
        aria-label={t('list.header', { count: displayCount })}
        aria-busy={veil}
      >
        <div
          className={`transition-opacity duration-200 ${veil ? 'opacity-45' : ''}`}
          style={{
            height: `${virtualizer.getTotalSize()}px`,
            width: '100%',
            position: 'relative',
          }}
        >
          {virtualItems.map(virtualItem => {
            const account = getAccountByIndex(virtualItem.index);

            const position = {
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              transform: `translateY(${virtualItem.start}px)`,
            } as const;

            if (!account) {
              return (
                <div key={virtualItem.key} style={{ ...position, height: `${rowEstimate}px` }}>
                  <SkeletonItem first={virtualItem.index === 0} />
                </div>
              );
            }

            const handle = normalizeHandle(account.username);
            const markState = marksByUsername?.get(handle)?.state;
            const accountIndex =
              accountIndices === null ? virtualItem.index : accountIndices[virtualItem.index];
            const fading = fadingUsernames?.has(handle) ?? false;

            return (
              <div
                key={virtualItem.key}
                ref={virtualizer.measureElement}
                data-index={virtualItem.index}
                style={position}
              >
                <AccountItem
                  account={account}
                  index={virtualItem.index}
                  accountIndex={accountIndex}
                  totalCount={displayCount}
                  openList={openList}
                  readyMade={readyMade}
                  onAccountClick={onAccountClick}
                  onProfileOpen={onProfileOpen}
                  markState={markState}
                  fading={fading}
                  onUndoMark={onUndoMark}
                  dateZones={dateZones}
                  formatDate={formatDate}
                />
              </div>
            );
          })}
        </div>
      </div>
      {/* The wave over the old rows while a slow refilter computes; rows stay clickable. */}
      {veil && <Skeleton veil className="absolute inset-0 rounded-none pointer-events-none" />}
    </div>
  );
});
