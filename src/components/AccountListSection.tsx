import { Search, X, ArrowUpDown, Database, Upload, Filter } from 'lucide-react';
import { FilterChips } from './FilterChips';
import { AppliedFilters } from './AppliedFilters';
import { Sheet, SheetContent, SheetTrigger } from './ui/sheet';
import { FollowRequestsCaveat } from './FollowRequestsCaveat';
import { TruncatedFileCaveat } from './TruncatedFileCaveat';
import { StaleDatesHint } from './StaleDatesHint';
import { AccountList } from './AccountList';
import { ResultsStatCards } from './results/ResultsStatCards';
import { ResultsCountLine } from './results/ResultsCountLine';
import { ResultsLoadingStatus } from './results/ResultsLoadingStatus';
import { FeedbackPrompt } from './FeedbackPrompt';
import { PrefixedLink } from './PrefixedLink';
import { AdSlot } from './ads/AdSlot';
import { RemoveAdsLink } from '@/components/pro/RemoveAdsLink';
import { ResultsRescueBanner } from './results/ResultsRescueBanner';
import {
  ResultsCleanupInvite,
  ResultsCleanupModals,
  ResultsMarkFilterChips,
  ResultsMarkedListControls,
} from './results/ResultsCleanupOverlay';
import { Alert, AlertDescription, AlertTitle } from './ui/alert';
import { ResultsExportControls } from './export/ResultsExportControls';
import { useListName } from './results/use-list-entry';
import type { BadgeKey, BadgeMap } from '@/core/types';
import { BADGE_ORDER } from '@/core/badges';
import { RESCUE_PLAN_BANNER_ENABLED } from '@/config/feature-flags';
import { useAccountFiltering } from '@/hooks/useAccountFiltering';
import { useBadgeCounts } from '@/hooks/useBadgeCounts';
import { useResultsSelection } from '@/hooks/useResultsSelection';
import { useCleanupQueue } from '@/hooks/useCleanupQueue';
import { useUploadCaveats } from '@/hooks/useUploadCaveats';
import type { UploadCaveatsState } from '@/hooks/useUploadCaveats';
import type { CountsStatus, ListStatus } from '@/hooks/useAccountFiltering';
import { useTimeOnResults } from '@/hooks/useTimeOnResults';
import { useFilterSteps } from '@/hooks/useFilterSteps';
import { analytics } from '@/lib/analytics';
import { relationFromBadges } from '@/lib/cleanup/actions';
import { applyHiddenIndicesOverlay } from '@/lib/cleanup/filter-overlay';
import { claimProIntro } from '@/lib/pro/pro-intro';
import {
  combinationOf,
  recordClearAll,
  recordEmptyResult,
  recordToggle,
} from '@/lib/stats/filter-session';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

/** What the applied selection means to a reader, as text and as an empty-state fact. */
interface SelectionSummary {
  /** The rendered state line: one of three, never a dangling separator. */
  stateLine: string;
  /** The single applied filter, or undefined when zero or several are applied. */
  activeFilter?: { label: string };
}

/**
 * Extracted rather than inlined, and the reason is a budget rather than taste:
 * `AccountListSection` sat at exactly ESLint's `complexity` ceiling of 20 before
 * this, and `lint:strict` runs `--max-warnings 0`, so one more branch in the
 * component body fails CI. Complexity is counted per function, so moving the
 * branches out is what buys room — condensing them would not.
 *
 * The name is not decoration either: a control already lit on arrival gives
 * perception no transient to attach to, and `aria-live` does not announce
 * initial content, so the filter's name has to be in the rendered text or it is
 * nowhere.
 */
function describeSelection({
  filters,
  displayCount,
  totalCount,
  language,
  t,
}: {
  filters: Set<BadgeKey>;
  displayCount: number;
  totalCount: number;
  language: string;
  t: TFunction<'results'>;
}): SelectionSummary {
  const appliedBadges = BADGE_ORDER.filter(badge => filters.has(badge));
  const appliedLabels = appliedBadges.map(badge => t(`badges.${badge}`));

  // The label is all that crosses: the empty state may name the filter and say
  // nothing about the export. A per-badge count cannot support more than that —
  // `getBadgeStats` returns 0 both for a badge whose file was missing from the
  // download and for one whose file was present and empty.
  const onlyBadge = appliedBadges.length === 1 ? appliedBadges[0] : undefined;
  const activeFilter = onlyBadge && appliedLabels[0] ? { label: appliedLabels[0] } : undefined;

  const filtered = displayCount.toLocaleString(language);
  const total = totalCount.toLocaleString(language);

  if (appliedLabels.length === 0) {
    return {
      stateLine:
        displayCount === totalCount
          ? t('header.showingAll', { total })
          : t('header.showing', { filtered, total }),
      activeFilter,
    };
  }

  if (appliedLabels.length === 1) {
    return {
      stateLine: t('header.showingOne', { filtered, total, filterName: appliedLabels[0] }),
      activeFilter,
    };
  }

  return {
    stateLine: t('header.showingMany', { filtered, total, count: appliedLabels.length }),
    activeFilter,
  };
}

/** Stands in until it is known which list is open: nothing is filtered and none is named. */
const UNDECIDED = new Set<BadgeKey>();

/**
 * Which list is open, and the counts that decide it. Until `ready` the file hash is withheld
 * from the filtering hook: an answer for "everyone" computed meanwhile would be shown as the
 * previous list while the real one loads.
 */
function useOpenList(fileHash: string) {
  const counts = useBadgeCounts(fileHash);
  const selection = useResultsSelection(fileHash, counts.filterCounts, counts.countsStatus);
  return {
    ...counts,
    ...selection,
    filters: selection.ready ? selection.filters : UNDECIDED,
    filteringHash: selection.ready ? fileHash : null,
  };
}

/**
 * What the page may say about this file yet. Nothing — no caveat, no stale-dates hint, no date
 * line — until both the counts and the caveat record have been read: a caveat that appears a
 * second after the numbers it qualifies reads as a change in the data. Outside the component
 * for the same `complexity` budget as `describeSelection`.
 */
function readiness(
  countsStatus: CountsStatus,
  caveats: UploadCaveatsState,
  isSample: boolean,
  selectionReady: boolean,
  listStatus: ListStatus
) {
  const initialReady = selectionReady && countsStatus !== 'loading' && caveats.isRead;
  return {
    initialReady,
    // Before the list is chosen the indices are `null`, which would export everyone.
    exportBlocked: !selectionReady || listStatus !== 'ready',
    cleanupEnabled: !isSample && initialReady,
    followRequestsUnreadable: initialReady && caveats.followRequestsUnreadable,
    truncatedRelationshipFile: initialReady
      ? caveats.truncatedRelationshipFile
      : ('not-applicable' as const),
    dateZones: initialReady ? caveats.dateZones : null,
    datesStale: initialReady && caveats.datesStale,
  };
}

function deriveListView({
  filteredIndices,
  totalCount,
  hiddenIndices,
  sortOrder,
}: {
  filteredIndices: number[] | null;
  totalCount: number;
  hiddenIndices: ReadonlySet<number>;
  sortOrder: 'asc' | 'desc';
}) {
  const sortedIndices =
    filteredIndices === null
      ? null
      : sortOrder === 'desc'
        ? [...filteredIndices].reverse()
        : filteredIndices;
  const visibleIndices = applyHiddenIndicesOverlay(
    sortedIndices,
    totalCount,
    hiddenIndices,
    sortOrder
  );
  const rawDisplayCount = sortedIndices === null ? totalCount : sortedIndices.length;
  const displayCount = visibleIndices === null ? totalCount : visibleIndices.length;
  return { sortedIndices, visibleIndices, rawDisplayCount, displayCount };
}

/**
 * Whether the chips' contextual counts belong to an earlier selection (they arrive after the
 * toggle). Not while the list is in error: an engine that is down will not send them, and a
 * skeleton that never resolves is a claim of progress nobody is making.
 */
function chipsPending(
  candidateCountsFor: string | null,
  filters: Set<BadgeKey>,
  listStatus: ListStatus
): boolean {
  return listStatus !== 'error' && candidateCountsFor !== combinationOf(filters);
}

/**
 * Sticky search + sort toolbar extracted from AccountListSection to stay
 * within the ESLint complexity budget while adding a clear-search control.
 */
function SearchSortBar({
  query,
  onQueryChange,
  sortOrder,
  onToggleSort,
  t,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  sortOrder: 'asc' | 'desc';
  onToggleSort: () => void;
  t: TFunction<'results'>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="sticky top-16 md:top-20 z-10 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 -mx-4 px-4 py-3">
      <div className="flex items-center gap-2">
        <div className="relative flex-grow md:w-80">
          <Search
            className="absolute start-4 top-1/2 -translate-y-1/2 text-muted-foreground"
            size={18}
            aria-hidden="true"
          />
          <label htmlFor="account-search" className="sr-only">
            {t('search.placeholder')}
          </label>
          <input
            ref={inputRef}
            id="account-search"
            type="text"
            placeholder={t('search.placeholder')}
            value={query}
            onChange={e => onQueryChange(e.target.value)}
            autoCorrect="off"
            autoCapitalize="none"
            inputMode="search"
            className="w-full h-12 sm:h-10 ps-11 pe-12 rounded-2xl border border-input bg-card focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/80 outline-none transition-all font-semibold text-base sm:text-sm shadow-sm"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                onQueryChange('');
                // The button unmounts with the query; keep focus where the reader types.
                inputRef.current?.focus();
              }}
              aria-label={t('search.clearAriaLabel')}
              className="absolute end-1 top-1/2 -translate-y-1/2 inline-flex size-11 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground cursor-pointer"
            >
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onToggleSort}
          className={`cursor-pointer p-3.5 rounded-2xl border transition-all shadow-sm shrink-0 ${
            sortOrder === 'desc'
              ? 'bg-primary text-primary-foreground border-primary'
              : 'bg-card border-border text-muted-foreground hover:text-primary-strong'
          }`}
          title={sortOrder === 'asc' ? t('sort.desc') : t('sort.asc')}
          aria-label={t('sort.ariaLabel', { defaultValue: 'Sort accounts' })}
          aria-pressed={sortOrder === 'desc'}
        >
          <ArrowUpDown size={20} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/**
 * Props for AccountListSection
 * Parameterized to support multiple data sources (user data vs sample data)
 */
export interface AccountListSectionProps {
  /** IndexedDB file hash for data lookup */
  fileHash: string;
  /** Total number of accounts in this dataset */
  accountCount: number;
  /** Display name for the dataset (e.g., "instagram_data.zip" or "Sample Data (Demo)") */
  filename: string;
  /** Whether this is sample/demo data (shows indicator banner) */
  isSample?: boolean;
  /**
   * The badge this page's `useFilterFromUrl` APPLIED from `?filter=`, when the
   * page applies it at all. Absent means nobody applied one here, and that is
   * the honest default: `/sample` renders this component and does not call the
   * hook, so a page that does not apply the parameter has nothing to pass and
   * the arrival is counted from the store instead.
   *
   * Passed rather than read from the URL because a URL states an intent and not
   * an outcome. Reading `?filter=` here reported `arrived_with: 1` on `/sample`
   * with nothing applied, and emitted a summary row for a visit in which the
   * reader did nothing — inflating both the arrival count and the denominator
   * every rate on this event is read against.
   */
  appliedUrlFilter?: BadgeKey | null;
}

export function AccountListSection({
  fileHash,
  accountCount,
  filename,
  isSample = false,
  // No default value, deliberately: a default in this destructuring is a BRANCH
  // against ESLint's per-function `complexity` budget, and this component sits
  // at exactly its ceiling of 20 (`lint:strict` runs `--max-warnings 0`, so a
  // warning fails CI). `undefined` and `null` are both falsy and both mean "no
  // page applied one", which is the only distinction the arrival reads.
  appliedUrlFilter,
}: AccountListSectionProps) {
  const { t, i18n } = useTranslation('results');
  const {
    filters,
    filteringHash,
    isDefault,
    ready,
    setFilters,
    filterCounts,
    countsStatus,
    retryCounts,
  } = useOpenList(fileHash);
  const {
    query,
    setQuery,
    filteredIndices,
    candidateCounts,
    candidateCountsFor,
    resultKey,
    resultFailed,
    isFiltering,
    totalCount,
    hasLoadedData,
    listStatus,
    retryEngines,
  } = useAccountFiltering({ fileHash: filteringHash, accountCount, filters });

  // Two independent reasons a count on this page can be wrong: a
  // follow-requests file we could not read (GH#41), and a required file that
  // arrived short because a date range was chosen when the export was
  // requested. One read answers both.
  const caveats = useUploadCaveats(fileHash);
  const {
    initialReady,
    cleanupEnabled,
    followRequestsUnreadable,
    truncatedRelationshipFile,
    dateZones,
    datesStale,
    exportBlocked,
  } = readiness(countsStatus, caveats, isSample, ready, listStatus);

  const cleanup = useCleanupQueue({
    fileHash,
    enabled: cleanupEnabled,
    truncatedRelationshipFile,
    dateZones,
  });

  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [isFilterSheetOpen, setFilterSheetOpen] = useState(false);

  // Track time on results for engagement analytics
  // V7: trackClick collects badge click data for aggregated summary event
  const { trackAction, trackClick, fireFilterSummary } = useTimeOnResults(
    accountCount,
    hasLoadedData
  );

  // The ROUTER's search string, never `window.location.search`. `unlock.ts`
  // strips the licence and checkout params with `window.history.replaceState`,
  // and @remix-run/router resyncs only on `popstate` — which `replaceState` does
  // not fire. `main.tsx` now strips before the router exists (GH#312), so the
  // two start out agreeing; any later bare `replaceState` would split them again,
  // and the sessions where they disagree are the ones that bought an export.
  const { search } = useLocation();

  const { sortedIndices, visibleIndices, rawDisplayCount, displayCount } = useMemo(
    () =>
      deriveListView({
        filteredIndices,
        totalCount,
        hiddenIndices: cleanup.hiddenIndices,
        sortOrder,
      }),
    [filteredIndices, totalCount, cleanup.hiddenIndices, sortOrder]
  );

  const { notifyProfileOpened, countsByState, hideProcessed, setHideProcessed } = cleanup;
  const handleListProfileOpen = useCallback(
    (username: string, badges: BadgeMap, accountIndex?: number) => {
      notifyProfileOpened(username, 'list', relationFromBadges(badges), accountIndex);
    },
    [notifyProfileOpened]
  );

  const headerActions = useMemo(
    () => (
      <ResultsMarkedListControls
        enabled={cleanupEnabled}
        countsByState={countsByState}
        hideProcessed={hideProcessed}
        onToggleHideProcessed={setHideProcessed}
      />
    ),
    [cleanupEnabled, countsByState, hideProcessed, setHideProcessed]
  );

  // The only clear-all in the shipped surface after the filter card lost its
  // Reset button, so it is the only `filter_clear_all` call site in `src/`.
  // This emit is written fresh rather than moved: FilterChips' `handleClearAll`
  // called `onFiltersChange` and never reached this function, so there was
  // nothing to reroute.
  //
  // Note what this control actually does — it empties the search box too, not
  // only the filters.
  const handleClearFilters = () => {
    analytics.filterClearAll(filters.size);
    setFilters(new Set(), recordClearAll);
    setQuery('');
    trackAction();
  };

  const handleRemoveFilter = (badgeType: BadgeKey) => {
    const newFilters = new Set(filters);
    newFilters.delete(badgeType);
    setFilters(newFilters, () => recordToggle(badgeType, 'disable', newFilters, 'chip'));
    trackAction();
  };

  const handleStatCardClick = (badgeType: BadgeKey) => {
    // Exclusive: an inactive card replaces the selection, so the badges it drops
    // are recorded as `replaced` on this one step. Multi-select is the sheet's.
    const isActive = filters.has(badgeType);
    const action = isActive ? 'disable' : 'enable';
    const newFilters = isActive
      ? new Set([...filters].filter(b => b !== badgeType))
      : new Set<BadgeKey>([badgeType]);
    const replaced = isActive ? new Set<BadgeKey>() : new Set(filters);

    setFilters(newFilters, () =>
      recordToggle(badgeType, action, newFilters, 'stat_card', replaced)
    );
    trackAction();
  };

  // Step 0 at arrival, then one `filter_step` per action as its list
  // resolves, plus the `filter_anomaly` tripwire. The arrival record that used
  // to sit here lives in the hook now, ahead of the resolution it feeds.
  useFilterSteps({
    filters,
    isDefaultSelection: isDefault,
    selectionReady: ready,
    query,
    hasLoadedData,
    isFiltering,
    resultKey,
    resultFailed,
    displayCount: rawDisplayCount,
    totalCount,
    filterCounts,
    candidateCounts,
    candidateCountsFor,
    appliedUrlFilter,
    search,
  });

  // The empty result is the finding, and the exit that follows it is the one
  // most likely to lose its beacon. Emit at the moment it happens, not only on
  // the way out — seq supersedes, so this costs one extra row in exactly the
  // sessions worth a row and changes nothing about how the series is read.
  //
  // `!isFiltering` is load-bearing: a list still resolving is not a dead end,
  // and reporting one would be reporting a measurement not taken as a zero.
  useEffect(() => {
    if (filters.size > 0 && hasLoadedData && !isFiltering && rawDisplayCount === 0) {
      recordEmptyResult();
      fireFilterSummary();
    }
  }, [filters.size, hasLoadedData, isFiltering, rawDisplayCount, fireFilterSummary]);

  const listName = useListName(filters);

  // The header chip's intro plays on the first results view of the tab session
  // only. Set after mount, so the prerender and the hydrated tree agree.
  const [proIntro, setProIntro] = useState(false);
  useEffect(() => {
    if (claimProIntro()) setProIntro(true);
  }, []);

  const { stateLine, activeFilter } = describeSelection({
    filters,
    displayCount,
    totalCount,
    language: i18n.language,
    t,
  });

  return (
    // data-results-view: styles.css times the Pro owner's chip sheen from this.
    // data-pro-intro: the available chip's "twice round", once per tab session.
    <div
      data-results-view=""
      data-pro-intro={proIntro ? '' : undefined}
      className="max-w-7xl mx-auto py-6 md:py-16 space-y-6 md:space-y-12 animate-in fade-in duration-500 mb-12"
    >
      <ResultsLoadingStatus busy={!initialReady || listStatus === 'loading'} />
      {/* Sample Data Indicator Banner */}
      {isSample && (
        <Alert className="border-blue-200 bg-blue-50 dark:border-blue-900 dark:bg-blue-950/50">
          <Database className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <AlertTitle className="text-blue-800 dark:text-blue-200">{t('sample.banner')}</AlertTitle>
          <AlertDescription className="block text-blue-700 dark:text-blue-300">
            {t('sample.hint')}{' '}
            <PrefixedLink
              to="/upload"
              className="font-semibold underline underline-offset-2 hover:text-blue-900 dark:hover:text-blue-100"
            >
              <Upload className="h-3 w-3 inline align-text-bottom" aria-hidden="true" />{' '}
              {t('sample.uploadPrompt')}
            </PrefixedLink>{' '}
            {t('sample.toSeeReal')}
          </AlertDescription>
        </Alert>
      )}

      {/* Heading in normal flow. It used to live in the sticky container, where
          on mobile it stacked into a column and pinned ~176px under the 64px app
          header — about a third of the viewport, permanently. */}
      <div>
        <h1 className="text-3xl md:text-5xl font-display font-extrabold mb-2 tracking-tight">
          {t('header.title')}
        </h1>
        <p className="text-muted-foreground text-sm font-medium">
          {t('header.fileInfo', { filename, count: totalCount })}
        </p>
        <StaleDatesHint stale={datesStale} isSample={isSample} />
      </div>

      {/* Sticky: search and sort only. */}
      <SearchSortBar
        query={query}
        onQueryChange={setQuery}
        sortOrder={sortOrder}
        onToggleSort={() => setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'))}
        t={t}
      />

      {/* Top Cards - Priority View */}
      <ResultsStatCards
        filterCounts={filterCounts}
        countsStatus={countsStatus}
        filters={filters}
        onToggle={handleStatCardClick}
        onRetry={retryCounts}
        disabled={!ready}
      />

      {/* Between the "Not Following" stat card and the filter chips — the two
          places these counts are read — and full width in both layouts,
          because the sidebar it would otherwise sit in is 20rem on desktop. */}
      {followRequestsUnreadable && <FollowRequestsCaveat />}
      <TruncatedFileCaveat truncated={truncatedRelationshipFile} />

      {/* Main Content Layout - grid for flexible banner positioning */}
      <div className="grid grid-cols-1 lg:grid-cols-[20rem_1fr] gap-6 md:gap-12">
        <ResultsRescueBanner
          enabled={RESCUE_PLAN_BANNER_ENABLED}
          isSample={isSample}
          countsStatus={countsStatus}
          filterCounts={filterCounts}
          totalCount={totalCount}
        />

        {/* Filters Sidebar: what is applied stays on the page; choosing is a
            sheet on every viewport. A lit control in the option space cannot
            carry applied state — it lights identically whether the reader
            tapped it or arrived with it already on from localStorage.

            Deliberately NOT sticky. The `lg:sticky lg:top-24` that stood here
            was carried over from the option space, where it sat inside what is
            now a `fixed` sheet and did nothing at all. Made effective on this
            card, it pinned it at 96px while the search bar's stuck box runs
            64px to ~142px: ~46px of permanent overlap, and the bar paints over
            it (the bar carries `z-10`, this card would have `z-index: auto`),
            so the applied-filters heading disappeared on scroll.

            An offset that cleared it would have to be derived from a sibling's
            rendered height. Nothing here can verify such a number — jsdom lays
            nothing out — and it rots on the next padding or font change. It
            would also inherit an unfixed bug: the bar sticks at `top-16` (64px)
            under an `md:h-20` (80px) header, so above 768px the bar is already
            16px too high, and the card's offset would bake that in.
            Gated by AccountListSection.test.tsx -> "sticky layering". */}
        <div className="space-y-6">
          <div className="bg-card p-5 md:p-6 rounded-4xl border border-border shadow-sm space-y-5">
            <AppliedFilters
              selectedFilters={filters}
              onRemove={handleRemoveFilter}
              onClearAll={handleClearFilters}
            />
            <Sheet open={isFilterSheetOpen} onOpenChange={setFilterSheetOpen}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  className="cursor-pointer w-full min-h-11 flex items-center justify-center gap-2 py-3 rounded-2xl border border-border bg-muted/50 hover:bg-accent text-sm font-semibold hover:border-primary/40 transition-colors"
                >
                  <Filter size={14} className="text-primary-strong" aria-hidden="true" />
                  {filters.size > 0
                    ? t('filters.openSheetWithCount', { count: filters.size })
                    : t('filters.openSheet')}
                </button>
              </SheetTrigger>
              <SheetContent title={t('filters.title')}>
                <FilterChips
                  selectedFilters={filters}
                  onFiltersChange={setFilters}
                  filterCounts={filterCounts}
                  candidateCounts={candidateCounts}
                  candidateCountsPending={chipsPending(candidateCountsFor, filters, listStatus)}
                  countsLoading={countsStatus === 'loading'}
                  countsUnavailable={countsStatus === 'error'}
                  truncatedRelationshipFile={truncatedRelationshipFile}
                />
                <ResultsMarkFilterChips enabled={cleanupEnabled} cleanup={cleanup} />
              </SheetContent>
            </Sheet>
          </div>
          {/* Under the filters in the sidebar: the queue is a way to act on the same list,
              so it sits with the controls that shape it. Its twin under the list serves the
              single column, where the sidebar comes before the rows. */}
          <ResultsCleanupInvite
            enabled={cleanupEnabled}
            cleanup={cleanup}
            surface="filters"
            className="hidden lg:block"
          />
        </div>

        {/* The only promo above the list. On desktop it takes the full-width
            row the rescue plan banner used to hold — the position, never its
            styling. In the single column it stays where it sits in the DOM,
            between the filters and the list: the reader has just narrowed their
            results and is about to look at them, which is the one moment on this
            page they are neither typing nor scanning rows.

            Order comes from the DOM, not from `order-*` utilities, so it is also
            the order a screen reader announces; `lg:order-first` is the single
            documented exception. The margins are policy, not taste: FilterChips
            are tappable on one side and account rows on the other, and an ad
            butted against either invites accidental clicks. */}
        {!isSample && (
          // The wrapper takes the grid placement; data-pro-hide drops the margins
          // too for a Pro owner. Remove ads sits inside the slot, under the unit.
          <div data-pro-hide="" className="my-4 lg:order-first lg:col-span-2 lg:mt-0">
            <AdSlot
              name="results"
              slot={import.meta.env.VITE_ADSENSE_SLOT_RESULTS}
              footer={<RemoveAdsLink slot={import.meta.env.VITE_ADSENSE_SLOT_RESULTS} />}
            />
          </div>
        )}

        {/* Account List */}
        <div className="min-w-0">
          {/* Content header for the list: what you are looking at on the left,
              what it costs to take it with you on the right. Deliberately
              outside the list card — the card is the virtualiser's measured
              box, and the trigger sits where every reviewed competitor puts
              export, at the top of the content area rather than in a toolbar.

              The count carries the live region that used to be a separate
              sr-only span. Two elements saying the same thing read it twice to
              a screen reader; one visible element that also announces is both
              cheaper and honest about what sighted users can see. */}
          <div className="flex items-center justify-between gap-3 mb-3 md:mb-4">
            <ResultsCountLine
              stateLine={stateLine}
              listStatus={listStatus}
              initialReady={initialReady}
            />
            {/* Sample data is demo content — never worth paying to export.
                Export uses sortedIndices (filtered + searched) rather than visibleIndices so
                the non-destructive Hide Marked visual overlay never silently drops marked rows. */}
            {!isSample && (
              <ResultsExportControls
                fileHash={fileHash}
                indices={sortedIndices}
                totalCount={totalCount}
                filters={BADGE_ORDER.filter(badge => filters.has(badge))}
                searchApplied={query.trim() !== ''}
                listName={listName}
                blocked={exportBlocked}
              />
            )}
          </div>

          <AccountList
            fileHash={fileHash}
            accountCount={accountCount}
            accountIndices={visibleIndices}
            hasLoadedData={hasLoadedData}
            listStatus={listStatus}
            onRetry={retryEngines}
            initialReady={initialReady}
            activeFilter={activeFilter}
            searchActive={query.length > 0}
            onClearFilters={handleClearFilters}
            onAccountClick={trackClick}
            onProfileOpen={handleListProfileOpen}
            marksByUsername={cleanupEnabled ? cleanup.marks : undefined}
            onUndoMark={cleanup.undoMark}
            fadingUsernames={cleanup.fadingUsernames}
            headerActions={headerActions}
            dateZones={dateZones}
          />
          <ResultsCleanupInvite
            enabled={cleanupEnabled}
            cleanup={cleanup}
            surface="list_end"
            className="mt-4 md:mt-6 lg:hidden"
          />
        </div>
      </div>

      {/* Reciprocity ordering: after the value, not before the list. Has no
          dismiss — asking what to build next isn't a repeatable annoyance — and
          carries its own disclosure notice instead of a close control. Delivers
          quietly without competing with primary CTAs. */}
      <FeedbackPrompt isSample={isSample} />

      <ResultsCleanupModals enabled={cleanupEnabled} cleanup={cleanup} />
    </div>
  );
}
