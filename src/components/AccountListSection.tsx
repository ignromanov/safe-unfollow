import { Search, X, Database, Upload } from 'lucide-react';
import { FollowRequestsCaveat } from './FollowRequestsCaveat';
import { OptionalFilesCaveat } from './OptionalFilesCaveat';
import { TruncatedFileCaveat } from './TruncatedFileCaveat';
import { StaleDatesHint } from './StaleDatesHint';
import { AccountList } from './AccountList';
import { FeedbackPrompt } from './FeedbackPrompt';
import { PrefixedLink } from './PrefixedLink';
import { cleanupEntryOf, queueSizeOf } from './results/cleanup-entry';
import { CombinedFilters } from './results/CombinedFilters';
import { CountsFailed } from './results/CountsFailed';
import { RESULTS_FIELD_HEIGHT, RESULTS_PAGE, RESULTS_SEARCH } from './results/layout-class';
import { COMBINE_ID, ListMenu } from './results/ListMenu';
import { ALL_LISTS_ID, ListRail } from './results/ListRail';
import { ListSheet } from './results/ListSheet';
import { ResultsActions } from './results/ResultsActions';
import {
  ResultsAskSwitch,
  ResultsCleanupModals,
  ResultsMarkedListControls,
} from './results/ResultsCleanupOverlay';
import { ResultsFilterSheet } from './results/ResultsFilterSheet';
import { ResultsHeading } from './results/ResultsHeading';
import { ResultsLoadingStatus } from './results/ResultsLoadingStatus';
import { ResultsRescueBanner } from './results/ResultsRescueBanner';
import { SearchMatches } from './results/SearchMatches';
import { SortControl, UndatedNote } from './results/SortControl';
import { ResultsColumns } from './ResultsSkeleton';
import { Alert, AlertDescription, AlertTitle } from './ui/alert';
import { ResultsExportControls } from './export/ResultsExportControls';
import type { ExportListState } from '@/lib/export/types';
import type { ListId } from './results/list-visuals';
import { ReadyMadeButtons } from './results/ReadyMadeButtons';
import { useListName, useReadyMadeName } from './results/use-list-entry';
import type { BadgeKey, BadgeMap } from '@/core/types';
import { BADGE_ORDER } from '@/core/badges';
import { RESCUE_PLAN_BANNER_ENABLED } from '@/config/feature-flags';
import { useAccountFiltering } from '@/hooks/useAccountFiltering';
import { useAutoAds } from '@/hooks/useAutoAds';
import { useCleanupQueue } from '@/hooks/useCleanupQueue';
import { useUploadCaveats } from '@/hooks/useUploadCaveats';
import type { UploadCaveatsState } from '@/hooks/useUploadCaveats';
import type { CountsStatus, ListStatus } from '@/hooks/useAccountFiltering';
import { useHeadingCounts } from '@/hooks/useHeadingCounts';
import { useHasPro } from '@/hooks/useHasPro';
import { useHeadingFocus } from '@/hooks/useHeadingFocus';
import { useListChoices } from '@/hooks/useListChoices';
import { useListOrder } from '@/hooks/useListOrder';
import { useMarksWait } from '@/hooks/useMarksWait';
import { useOpenList } from '@/hooks/useOpenList';
import { useReadyMadeSelection } from '@/hooks/useReadyMadeSelection';
import { useTimeOnResults } from '@/hooks/useTimeOnResults';
import { useFilterSteps } from '@/hooks/useFilterSteps';
import { relationFromBadges } from '@/lib/cleanup/actions';
import { applyHiddenIndicesOverlay } from '@/lib/cleanup/filter-overlay';
import { claimProIntro } from '@/lib/pro/pro-intro';
import { openListOf } from '@/lib/results/open-list';
import { offeredUnder, readyMadeList, type ReadyMadeId } from '@/lib/results/ready-made';
import { recordEmptyResult, resultKeyOf } from '@/lib/stats/filter-session';
import { cn } from '@/lib/utils';
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

const EMPTY_BADGES: readonly BadgeKey[] = [];

/**
 * What the page may say about this file yet. Nothing — no list, no caveat, no stale-dates hint —
 * until it is known which list is open and both the counts and the caveat record have been read:
 * a caveat that appears a second after the numbers it qualifies reads as a change in the data.
 * Outside the component because ESLint counts `complexity` per function and the component is
 * close to the ceiling of 20.
 */
function readiness(
  countsStatus: CountsStatus,
  caveats: UploadCaveatsState,
  isSample: boolean,
  selectionReady: boolean,
  /** The sizes are still to come: rows in the sidebar, and maybe buttons under the heading. */
  readyMadePending: boolean
) {
  // The sample offers no ready-made lists, so it does not wait for their sizes.
  const sizesReady = isSample || !readyMadePending;
  const initialReady = selectionReady && sizesReady && countsStatus !== 'loading' && caveats.isRead;
  return {
    initialReady,
    cleanupEnabled: !isSample && initialReady,
    followRequestsUnreadable: initialReady && caveats.followRequestsUnreadable,
    unreadableOptionalBadges: initialReady
      ? (caveats.unreadableOptionalBadges ?? EMPTY_BADGES)
      : EMPTY_BADGES,
    truncatedRelationshipFile: initialReady
      ? caveats.truncatedRelationshipFile
      : ('not-applicable' as const),
    dateZones: initialReady ? caveats.dateZones : null,
    datesStale: initialReady && caveats.datesStale,
  };
}

/** For the empty list: the filter that emptied it, when it can only be the one. */
function activeFilterOf(
  filters: Set<BadgeKey>,
  readyMadeName: string | null,
  t: TFunction<'results'>
) {
  if (readyMadeName !== null) return { label: readyMadeName };
  const [only] = filters;
  return only && filters.size === 1 ? { label: t(`badges.${only}`) } : undefined;
}

/** The list the rows on screen are of: right after a choice they are still those of the last one. */
function useListOfRows(openList: ListId | null, readyMade: ReadyMadeId | null, settled: boolean) {
  const [held, setHeld] = useState({ openList, readyMade });
  if (!settled || (held.openList === openList && held.readyMade === readyMade)) return held;
  const now = { openList, readyMade };
  setHeld(now);
  return now;
}

/** The date a ready-made list is built on: its rows show that one and sort by it. */
function dateBadgeOf(readyMade: ReadyMadeId | null) {
  return readyMade === null ? null : (readyMadeList(readyMade).date?.badge ?? null);
}

/** `settled` and not `ready`: while a search waits to be asked, the rows are those without it. */
function exportStateOf(settled: boolean, listStatus: ListStatus): ExportListState {
  if (settled) return 'settled';
  return listStatus === 'error' ? 'failed' : 'pending';
}

/**
 * Sticky search + sort toolbar extracted from AccountListSection to stay
 * within the ESLint complexity budget while adding a clear-search control.
 */
function SearchSortBar({
  query,
  onQueryChange,
  children,
  t,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  /** The sort control. */
  children: ReactNode;
  t: TFunction<'results'>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div
      className={cn(
        'sticky top-16 md:top-20 z-10 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60',
        RESULTS_SEARCH
      )}
    >
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-grow">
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
            className={cn(
              'w-full ps-11 rounded-2xl border border-input bg-card placeholder:text-muted-foreground placeholder-shown:text-ellipsis focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/80 outline-none transition-all font-semibold text-base sm:text-sm shadow-sm',
              // Room for the clear button only while it is there: the placeholder needs the width.
              query ? 'pe-12' : 'pe-4',
              RESULTS_FIELD_HEIGHT
            )}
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
        {children}
      </div>
    </div>
  );
}

function SampleBanner() {
  const { t } = useTranslation('results');
  return (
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
  // against ESLint's per-function `complexity` budget, and this component is
  // close to its ceiling of 20 (`lint:strict` runs `--max-warnings 0`, so a
  // warning fails CI). `undefined` and `null` are both falsy and both mean "no
  // page applied one", which is the only distinction the arrival reads.
  appliedUrlFilter,
}: AccountListSectionProps) {
  const { t } = useTranslation('results');
  const {
    filters,
    filteringHash,
    isDefault,
    ready,
    setFilters: setStoredFilters,
    filterCounts,
    countsStatus,
    retryingCounts,
    retryCounts,
  } = useOpenList(fileHash);
  const {
    selected: readyMade,
    now,
    setFilters,
    openReadyMade,
  } = useReadyMadeSelection({ fileHash, filters, setFilters: setStoredFilters });
  const {
    query,
    setQuery,
    filteredIndices,
    candidateCounts,
    candidateCountsFor,
    readyMadeCounts,
    readyMadePending,
    dateOrderEngine,
    resultKey,
    resultFailed,
    isFiltering,
    totalCount,
    hasLoadedData,
    listStatus,
    retryEngines,
    wholeFileMatches,
    wholeFilePending,
  } = useAccountFiltering({
    fileHash: filteringHash,
    accountCount,
    filters,
    readyMade: { selected: readyMade, now },
  });

  // Independent reasons a count on this page can be wrong: a follow-requests
  // file we could not read (GH#41), another optional file we could not read
  // (GH#117), and a required file that arrived short because a date range was
  // chosen when the export was requested. One read answers all of them.
  const caveats = useUploadCaveats(fileHash);
  const {
    initialReady,
    cleanupEnabled,
    followRequestsUnreadable,
    unreadableOptionalBadges,
    truncatedRelationshipFile,
    dateZones,
    datesStale,
  } = readiness(countsStatus, caveats, isSample, ready, readyMadePending);

  const cleanup = useCleanupQueue({
    fileHash,
    enabled: cleanupEnabled,
    truncatedRelationshipFile,
    dateZones,
    list: readyMade,
  });

  const hasPro = useHasPro();
  const sort = useListOrder({
    fileHash,
    indices: filteredIndices,
    totalCount,
    listStatus,
    dateZones,
    engine: dateOrderEngine,
    datesOffered: !isSample,
    datesAllowed: hasPro,
    dateBadge: dateBadgeOf(readyMade),
  });

  const { rowsStatus, cleanupEntry } = useMarksWait(
    sort.listStatus,
    cleanupEntryOf(cleanupEnabled, cleanup, queueSizeOf(readyMade, readyMadeCounts, filterCounts))
  );

  const [sheet, setSheet] = useState<'lists' | 'filters' | null>(null);
  const combinedFrom = useRef(ALL_LISTS_ID);
  const combineFrom = (openerId: string) => {
    combinedFrom.current = openerId;
    setSheet('filters');
  };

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

  const rawDisplayCount = filteredIndices?.length ?? totalCount;
  const visibleIndices = useMemo(
    () => applyHiddenIndicesOverlay(sort.orderedIndices, totalCount, cleanup.hiddenIndices),
    [sort.orderedIndices, totalCount, cleanup.hiddenIndices]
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

  const openList = openListOf(filters);
  const { titleRef, landed, landOnHeading } = useHeadingFocus(openList, readyMade);
  const { chooseList, chooseReadyMade, removeFilter, resetAll, searchWholeFile } = useListChoices({
    filters,
    readyMade,
    setFilters,
    openReadyMade,
    setQuery,
    trackAction,
    landOnHeading,
  });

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
    readyMade,
    readyMadeCounts,
    appliedUrlFilter,
    search,
  });

  // The empty result is the finding, and the exit that follows it is the one
  // most likely to lose its beacon. Emit at the moment it happens, not only on
  // the way out — seq supersedes, so this costs one extra row in exactly the
  // sessions worth a row and changes nothing about how the series is read.
  //
  // `settled` and `!isFiltering` are load-bearing: a list still resolving is not a dead end, and
  // right after a choice the list on screen is still the previous one. Nor is our own default:
  // the reader has not chosen a list yet.
  const settled = listStatus === 'ready' && resultKey === resultKeyOf(filters, query, readyMade);
  const isDeadEnd = !isDefault && filters.size > 0 && settled && rawDisplayCount === 0;
  useEffect(() => {
    if (isDeadEnd && hasLoadedData && !isFiltering) {
      recordEmptyResult();
      fireFilterSummary();
    }
  }, [isDeadEnd, hasLoadedData, isFiltering, fireFilterSummary]);

  const readyMadeName = useReadyMadeName(readyMade);
  const listName = useListName(filters, readyMadeName);

  // The header chip's intro plays on the first results view of the tab session
  // only. Set after mount, so the prerender and the hydrated tree agree.
  const [proIntro, setProIntro] = useState(false);
  useEffect(() => {
    if (claimProIntro()) setProIntro(true);
  }, []);

  // Google's Auto ads start only beside a list the reader can see, and never for the sample.
  const [rowsShown, markRowsShown] = useReducer(() => true, false);
  useAutoAds(rowsShown && !isSample);

  const listOfRows = useListOfRows(openList, readyMade, settled && !sort.pending);
  const counts = countsStatus === 'ready' ? filterCounts : null;
  const { filterCount, count, matches } = useHeadingCounts({
    filters,
    counts,
    readyMade,
    readyMadeCounts,
    totalCount,
    query,
    shown: rawDisplayCount,
    settled,
    failed: listStatus === 'error',
  });
  const picker = {
    openList,
    counts,
    totalCount,
    truncated: truncatedRelationshipFile,
    onChoose: chooseList,
    readyMade: {
      selected: readyMade,
      counts: readyMadeCounts,
      onChoose: (id: ReadyMadeId) => chooseReadyMade(id, 'list'),
    },
  };
  const fileLine = t('header.fileInfo', { filename, count: totalCount });

  return (
    // data-results-view: styles.css times the Pro owner's chip sheen from this.
    // data-pro-intro: the available chip's "twice round", once per tab session.
    <div data-results-view="" data-pro-intro={proIntro ? '' : undefined} className={RESULTS_PAGE}>
      <ResultsLoadingStatus busy={!initialReady || rowsStatus === 'loading'} />
      {/* What qualifies the numbers comes before them. */}
      <div className="mb-4 space-y-3 empty:hidden">
        {isSample && <SampleBanner />}
        {followRequestsUnreadable && <FollowRequestsCaveat />}
        <OptionalFilesCaveat badges={unreadableOptionalBadges} />
        <TruncatedFileCaveat truncated={truncatedRelationshipFile} />
        <StaleDatesHint stale={datesStale} isSample={isSample} />
        <ResultsRescueBanner
          enabled={RESCUE_PLAN_BANNER_ENABLED}
          isSample={isSample}
          countsStatus={countsStatus}
          filterCounts={filterCounts}
          totalCount={totalCount}
        />
      </div>

      <ResultsColumns
        ready={initialReady}
        isSample={isSample}
        sidebar={
          <nav aria-label={t('lists.railLabel')}>
            <p className="text-sm break-words text-muted-foreground">{fileLine}</p>
            <ListMenu
              {...picker}
              onCombine={() => combineFrom(COMBINE_ID)}
              combineId={COMBINE_ID}
            />
          </nav>
        }
        rail={
          <ListRail {...picker} onOpenMenu={() => setSheet('lists')} menuOpen={sheet === 'lists'} />
        }
        heading={
          <ResultsHeading
            openList={openList}
            readyMade={readyMade}
            filterCount={filterCount}
            count={count}
            truncated={truncatedRelationshipFile}
            titleRef={titleRef}
          />
        }
        headingFocused={landed}
        belowHeading={
          <>
            {countsStatus === 'error' && (
              <CountsFailed retrying={retryingCounts} onRetry={retryCounts} />
            )}
            <CombinedFilters filters={filters} onRemove={removeFilter} />
            <ReadyMadeButtons
              offered={offeredUnder(openList, truncatedRelationshipFile)}
              counts={readyMadeCounts}
              selected={readyMade}
              onChoose={id => chooseReadyMade(id, 'ready_made')}
            />
          </>
        }
        // Sample data is demo content — never worth paying to export.
        // Export uses filteredIndices (filtered + searched) rather than visibleIndices so
        // the non-destructive Hide Marked visual overlay never silently drops marked rows.
        // The file is written A to Z whatever the order here, so it does not wait for a sort.
        actions={
          !isSample && (
            <ResultsActions
              openList={openList}
              readyMade={readyMade}
              truncated={truncatedRelationshipFile}
              cleanup={cleanupEntry}
              renderExport={look => (
                <ResultsExportControls
                  {...look}
                  fileHash={fileHash}
                  indices={filteredIndices}
                  totalCount={totalCount}
                  filters={BADGE_ORDER.filter(badge => filters.has(badge))}
                  searchApplied={query.trim() !== ''}
                  listName={listName}
                  reportListName={readyMadeName}
                  listState={exportStateOf(settled, listStatus)}
                />
              )}
            />
          )
        }
      >
        {/* Sticky: search and sort only. */}
        <SearchSortBar query={query} onQueryChange={setQuery} t={t}>
          <SortControl
            order={sort.order}
            hasDates={sort.hasDates}
            datesAllowed={hasPro}
            onChoose={sort.choose}
          />
        </SearchSortBar>
        <SearchMatches count={count} matches={matches} />
        <UndatedNote shown={sort.undatedAtEnd} />

        {/* A box of its own: in the flex column the card would stretch to the sidebar. */}
        <div>
          <AccountList
            fileHash={fileHash}
            accountCount={accountCount}
            accountIndices={visibleIndices}
            rowsOrder={sort.rowsOrder}
            hasLoadedData={hasLoadedData}
            listStatus={rowsStatus}
            onRetry={retryEngines}
            openList={listOfRows.openList}
            readyMade={listOfRows.readyMade}
            activeFilter={activeFilterOf(filters, readyMadeName, t)}
            searchActive={query.length > 0}
            onClearFilters={resetAll}
            emptySearch={
              wholeFilePending || wholeFileMatches !== null
                ? {
                    listName,
                    matches: wholeFileMatches,
                    onShowAll: searchWholeFile,
                  }
                : undefined
            }
            onAccountClick={trackClick}
            onProfileOpen={handleListProfileOpen}
            marksByUsername={cleanupEnabled ? cleanup.marks : undefined}
            onUndoMark={cleanup.undoMark}
            fadingUsernames={cleanup.fadingUsernames}
            headerActions={headerActions}
            dateZones={dateZones}
            onRowsShown={markRowsShown}
          />
        </div>
        <ResultsAskSwitch enabled={cleanupEnabled} cleanup={cleanup} />
      </ResultsColumns>

      <ListSheet
        {...picker}
        open={sheet === 'lists'}
        onOpenChange={open => setSheet(open ? 'lists' : null)}
        onCombine={() => combineFrom(ALL_LISTS_ID)}
        fileLine={fileLine}
      />
      <ResultsFilterSheet
        open={sheet === 'filters'}
        onOpenChange={open => setSheet(open ? 'filters' : null)}
        returnFocusTo={() => combinedFrom.current}
        filters={filters}
        onFiltersChange={setFilters}
        filterCounts={filterCounts}
        countsStatus={countsStatus}
        candidateCounts={candidateCounts}
        candidateCountsFor={candidateCountsFor}
        listStatus={listStatus}
        truncated={truncatedRelationshipFile}
        cleanupEnabled={cleanupEnabled}
        cleanup={cleanup}
      />

      {/* Reciprocity ordering: after the value, not before the list. Has no
          dismiss — asking what to build next isn't a repeatable annoyance — and
          carries its own disclosure notice instead of a close control. Delivers
          quietly without competing with primary CTAs. */}
      <div className="mt-8 lg:mt-12">
        <FeedbackPrompt isSample={isSample} />
      </div>

      <ResultsCleanupModals enabled={cleanupEnabled} cleanup={cleanup} />
    </div>
  );
}
