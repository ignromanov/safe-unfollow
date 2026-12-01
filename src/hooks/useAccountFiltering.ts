import type { BadgeKey } from '@/core/types';
import { analytics } from '@/lib/analytics';
import { IndexedDBFilterEngine } from '@/lib/filtering/IndexedDBFilterEngine';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { combinationOf, resultKeyOf } from '@/lib/stats/filter-session';
import { useAppStore } from '@/lib/store';
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDebounce } from 'use-debounce';

import { useFilterWorker } from './useFilterWorker';

/**
 * Options for useAccountFiltering hook
 * fileHash and accountCount are now passed as parameters
 * to support multiple data sources (user data vs sample data)
 */
/** Whether the four all-time badge counts (`filterCounts`) are the answer yet. */
export type CountsStatus = 'loading' | 'ready' | 'error';

/**
 * Whether `filteredIndices` is the list for what is selected now.
 *
 * - `loading`: no answer has rendered for any selection yet (`null` still means "show all",
 *   so a surface must read this, not the indices);
 * - `refreshing`: an older answer is on screen while the current one computes;
 * - `error`: the current selection failed, or no engine came up — never "show everything".
 */
export type ListStatus = 'loading' | 'refreshing' | 'ready' | 'error';

/**
 * How long after mount (or the last `retryEngines`) the list may wait for an engine before it
 * says so. Past the worker's own 15 s init timeout, so a worker that fails slowly still gets its
 * fallback engine tried first.
 */
export const ENGINE_READY_DEADLINE_MS = 20_000;

export interface UseAccountFilteringOptions {
  fileHash: string | null;
  accountCount: number;
}

export function useAccountFiltering(options: UseAccountFilteringOptions) {
  const { fileHash, accountCount: totalCount } = options;

  const [query, setQuery] = useState('');
  // null = "show all" (no filters active, no search query) — avoids 8MB array for 1M accounts
  const [filteredIndices, setFilteredIndices] = useState<number[] | null>(null);
  const [isFiltering, setIsFiltering] = useState(false);
  const [processingTime, setProcessingTime] = useState<number>(0);
  // Which selection and query `filteredIndices` was computed for, and whether
  // it came from a failure (the catch below renders the whole list). Written in
  // the same update as the indices, so the two can never describe different
  // selections in one render. `isFiltering` cannot carry this: it lags
  // `setFilters` by a render and clears before the transition lands.
  const [result, setResult] = useState<{ key: string; failed: boolean } | null>(null);

  // Get filters from store (shared across all data sources)
  const filters = useAppStore(s => s.filters);
  const setStoreFilters = useAppStore(s => s.setFilters);

  // Convert filters Set to stable sorted array for comparison
  // We only recreate when size changes or content changes
  const filtersArray = useMemo(() => {
    return Array.from(filters).sort();
  }, [filters]);

  // Use Web Worker for filtering (keeps main thread responsive)
  const {
    filterToIndices: workerFilterToIndices,
    candidateCounts: workerCandidateCounts,
    isReady: isWorkerReady,
    hasError: workerHasError,
    retry: retryWorker,
  } = useFilterWorker({ fileHash, totalAccounts: totalCount });

  // Fallback filter engine for SSR/testing or when worker fails
  const filterEngineRef = useRef<IndexedDBFilterEngine | null>(null);

  // Debounce search query
  const [debouncedQuery] = useDebounce(query, 300);

  // Track previous filter array value to detect changes by content
  const prevFiltersArrayRef = useRef<string>('');

  // Show loading IMMEDIATELY when filters change (chips)
  useEffect(() => {
    const currentFiltersStr = filtersArray.join(',');
    const filtersChanged = currentFiltersStr !== prevFiltersArrayRef.current;

    if (filtersChanged) {
      setIsFiltering(true);
      prevFiltersArrayRef.current = currentFiltersStr;
    }
  }, [filtersArray]);

  // Show loading when debounced query is ready (after 300ms delay for search)
  useEffect(() => {
    // Only set loading if there's actually a query or filters
    if (debouncedQuery.trim() || filters.size > 0) {
      setIsFiltering(true);
    }
  }, [debouncedQuery, filters]);

  // Track ongoing filtering to prevent duplicates
  const isFilteringRef = useRef(false);
  // Track if component is mounted to prevent state updates after unmount
  const isMountedRef = useRef(true);
  // Track last search query for analytics deduplication
  const lastTrackedQueryRef = useRef<string>('');
  // AbortController to cancel previous filter requests (fixes race condition)
  const abortControllerRef = useRef<AbortController | null>(null);

  // Initialize fallback filter engine when fileHash changes (only if worker fails)
  // `init()` is async, so the engine existing is not the engine being usable:
  // querying it early throws "Not initialized", which lands in the catch below
  // and sets filteredIndices to null — the sentinel this hook reads as "show
  // all". Readiness is therefore state, not the presence of the ref.
  const [isFallbackReady, setIsFallbackReady] = useState(false);
  // Both engines are out only when the worker failed AND the fallback's init rejected.
  const [isFallbackFailed, setIsFallbackFailed] = useState(false);
  // Bumped by retryEngines(): re-runs the fallback init and restarts the deadline below.
  const [engineAttempt, setEngineAttempt] = useState(0);

  useEffect(() => {
    // Only initialize fallback engine if worker has error or not supported
    if (!workerHasError || !fileHash || totalCount === 0) {
      return;
    }

    let isActive = true;
    const engine = new IndexedDBFilterEngine();
    filterEngineRef.current = engine;

    engine
      .init(fileHash, totalCount)
      .then(() => {
        if (isActive) {
          setIsFallbackReady(true);
        }
      })
      .catch(error => {
        console.error('[useAccountFiltering] Failed to initialize fallback engine:', error);
        if (isActive) {
          setIsFallbackFailed(true);
        }
      });

    return () => {
      isActive = false;
      setIsFallbackReady(false);
      setIsFallbackFailed(false);
      engine.clear();
      filterEngineRef.current = null;
    };
  }, [fileHash, totalCount, workerHasError, engineAttempt]);

  // The deadline for any engine to come up. Recorded as the attempt it expired for, so a new
  // file or a retry is a fresh wait without a reset effect of its own.
  const attemptKey = `${fileHash}#${engineAttempt}`;
  const [expiredAttempt, setExpiredAttempt] = useState<string | null>(null);
  const engineReady = isWorkerReady || isFallbackReady;

  useEffect(() => {
    if (!fileHash || totalCount === 0 || engineReady) return;
    const id = setTimeout(() => setExpiredAttempt(attemptKey), ENGINE_READY_DEADLINE_MS);
    return () => clearTimeout(id);
  }, [fileHash, totalCount, engineReady, attemptKey]);

  const engineFailed =
    !engineReady && ((workerHasError && isFallbackFailed) || expiredAttempt === attemptKey);

  // One retry per error: a second tap in the same tick would restart a worker the first tap
  // just started. Released whenever the list status moves (see the effect below).
  const engineRetryLockRef = useRef(false);
  const retryEngines = useCallback(() => {
    if (engineRetryLockRef.current) return;
    engineRetryLockRef.current = true;
    // A failed result for this very selection would hold the status at `error` through the
    // whole re-init, so the tap would change nothing on screen. Drop it; an older good result
    // stays, so the list shows `refreshing` over it.
    setResult(r => (r?.failed ? null : r));
    setEngineAttempt(n => n + 1);
    retryWorker();
  }, [retryWorker]);

  // Stable reference to filters string for dependency tracking
  const filtersKey = filtersArray.join(',');

  // Effect to perform filtering when dependencies change
  useEffect(() => {
    // Early exit if no data
    if (!fileHash || totalCount === 0) {
      setFilteredIndices(null);
      setIsFiltering(false);
      isFilteringRef.current = false;
      return;
    }

    const activeFilters = filtersArray as BadgeKey[];

    // Fast path: no filters and no search — use null sentinel ("show all")
    if (activeFilters.length === 0 && !debouncedQuery.trim()) {
      // Cancel any pending requests
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }

      // null means "show all" — no 8MB array allocation
      setFilteredIndices(null);
      setResult({ key: resultKeyOf([], debouncedQuery), failed: false });
      setIsFiltering(false);
      isFilteringRef.current = false;
      return;
    }

    // Wait for whichever engine will answer to be ready. `workerHasError` only
    // says the worker is gone, not that anything can answer in its place.
    if (!isWorkerReady && !isFallbackReady) {
      return;
    }

    // If already filtering, cancel previous request and start new one
    if (isFilteringRef.current && abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    // Create new AbortController for this request
    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    isFilteringRef.current = true;
    const requestKey = resultKeyOf(activeFilters, debouncedQuery);

    // Choose filter method: worker (preferred) or fallback engine
    const performFilter = async (filters: BadgeKey[]): Promise<number[]> => {
      if (isWorkerReady) {
        // Use Web Worker (off main thread)
        return workerFilterToIndices(debouncedQuery, new Set(filters));
      } else if (filterEngineRef.current) {
        // Fallback to sync engine (main thread)
        return filterEngineRef.current.filterToIndices(debouncedQuery, filters);
      }
      return [];
    };

    performFilter(activeFilters)
      .then(indices => {
        // Check if this request was cancelled
        if (abortController.signal.aborted) {
          return;
        }

        // Only update state if component is still mounted and request not cancelled
        if (isMountedRef.current) {
          // Wrap in startTransition to keep UI responsive during large updates
          startTransition(() => {
            setFilteredIndices(indices);
            setResult({ key: requestKey, failed: false });
          });
          setProcessingTime(0);
          setIsFiltering(false);
          isFilteringRef.current = false;
          abortControllerRef.current = null;

          // Track search only if query changed and is non-empty
          const trimmedQuery = debouncedQuery.trim();
          if (trimmedQuery && trimmedQuery !== lastTrackedQueryRef.current) {
            lastTrackedQueryRef.current = trimmedQuery;
            const report = (...unfiltered: [number] | []) =>
              analytics.searchPerform(
                trimmedQuery.length,
                indices.length,
                totalCount,
                activeFilters.length > 0,
                ...unfiltered
              );
            // A filtered search that found nothing is either "filtered out" or
            // "not in your list", and they need opposite fixes. The same query
            // with no filters tells them apart. Asked only then, after the list
            // has already updated, so it costs the reader nothing.
            if (indices.length === 0 && activeFilters.length > 0) {
              performFilter([])
                .then(all => report(all.length))
                .catch(() => report());
            } else {
              report();
            }
          }
        }
      })
      .catch(error => {
        // Ignore abort errors (expected when cancelling)
        if (error instanceof Error && error.name === 'AbortError') {
          return;
        }

        console.error('[useAccountFiltering] Filter failed:', error);

        // Only update state if component is still mounted and request not cancelled
        if (isMountedRef.current && !abortController.signal.aborted) {
          setFilteredIndices(null);
          setResult({ key: requestKey, failed: true });
          setProcessingTime(0);
          setIsFiltering(false);
          isFilteringRef.current = false;
          abortControllerRef.current = null;
        }
      });

    // Cleanup function to cancel request on unmount or when dependencies change
    return () => {
      if (abortController) {
        abortController.abort();
      }
      isFilteringRef.current = false;
    };
    // Use filtersKey (string) instead of filtersArray (array) to prevent reruns
  }, [
    fileHash,
    totalCount,
    filtersKey,
    debouncedQuery,
    isWorkerReady,
    isFallbackReady,
    workerFilterToIndices,
    filtersArray,
  ]);

  // Calculate filter counts from IndexedDB
  const [filterCounts, setFilterCounts] = useState<Record<BadgeKey, number>>(
    {} as Record<BadgeKey, number>
  );

  // Which file the status belongs to: a status read for the previous file is `loading` for
  // this one, in the very render the hash changes — no effect has to run first.
  const [counts, setCounts] = useState<{ hash: string | null; status: CountsStatus }>({
    hash: null,
    status: 'loading',
  });
  const [countsAttempt, setCountsAttempt] = useState(0);
  const countsInFlightRef = useRef(false);

  useEffect(() => {
    if (!fileHash) return;
    let cancelled = false;
    countsInFlightRef.current = true;
    setCounts({ hash: fileHash, status: 'loading' });

    // One silent retry: a single failed IndexedDB read is common enough on a cold open
    // that it should not reach the reader as an error.
    const read = () => indexedDBService.getBadgeStats(fileHash);
    read()
      .catch(() => read())
      .then(
        stats => {
          if (cancelled) return;
          setFilterCounts(stats);
          setCounts({ hash: fileHash, status: 'ready' });
        },
        error => {
          console.error(error);
          // filterCounts keeps whatever it held: useFilterSteps reads it.
          if (!cancelled) setCounts({ hash: fileHash, status: 'error' });
        }
      )
      .finally(() => {
        if (!cancelled) countsInFlightRef.current = false;
      });

    return () => {
      cancelled = true;
      countsInFlightRef.current = false;
    };
  }, [fileHash, countsAttempt]);

  const countsStatus: CountsStatus = counts.hash === fileHash ? counts.status : 'loading';

  const retryCounts = useCallback(() => {
    // A double tap on the retry control must not start a second read.
    if (countsInFlightRef.current) return;
    countsInFlightRef.current = true;
    setCountsAttempt(n => n + 1);
  }, []);

  // Per-option counts against the live selection, alongside the all-time counts
  // above. Both are returned: filterCounts still feeds the stat cards, which are
  // not part of a selection.
  //
  // `null` is the "no count" state and is not the same as `{}` — an empty map
  // reads downstream as "every badge yields zero", which is a legitimate value
  // and would disable everything.
  const [candidateCounts, setCandidateCounts] = useState<Record<BadgeKey, number> | null>(null);
  // The selection those counts were computed for. They arrive asynchronously,
  // so between a toggle and the recompute they describe the PREVIOUS
  // selection; a prediction read off them then would be against the wrong set.
  const [candidateCountsFor, setCandidateCountsFor] = useState<string | null>(null);

  useEffect(() => {
    if (!fileHash || totalCount === 0) return;
    // The same path selection performFilter makes. Reading filterEngineRef alone
    // would never compute for a real reader: the fallback engine is constructed
    // only when the worker has failed, and production prefers the worker.
    if (!isWorkerReady && !isFallbackReady) return;

    let cancelled = false;

    const compute = async (): Promise<Record<BadgeKey, number> | null> =>
      isWorkerReady
        ? workerCandidateCounts(new Set(filtersArray))
        : (filterEngineRef.current?.candidateCounts(filtersArray) ?? null);

    compute()
      .then(counts => {
        if (cancelled) return;
        setCandidateCounts(counts);
        setCandidateCountsFor(counts === null ? null : combinationOf(filtersArray));
      })
      .catch(() => {
        if (cancelled) return;
        setCandidateCounts(null);
        setCandidateCountsFor(null);
      });

    return () => {
      cancelled = true;
    };
    // `filtersArray` and not `filtersKey`: the body reads the array, and the
    // two change together — it is memoized on the store's `filters` Set, which
    // Zustand replaces only when the selection actually changes. Listing both
    // was copied from the effect above, where the same pair is equally
    // redundant; that one is left alone as pre-existing.
  }, [fileHash, totalCount, filtersArray, isWorkerReady, isFallbackReady, workerCandidateCounts]);

  const clearFilters = useCallback(() => {
    // Cancel any pending filter requests
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    setQuery('');
    setStoreFilters(new Set());
    setFilteredIndices(null);
    setIsFiltering(false);
    isFilteringRef.current = false;
  }, [setStoreFilters]);

  // Cleanup effect to properly unmount
  useEffect(() => {
    // Mark component as mounted
    isMountedRef.current = true;

    // Cleanup function to run when component unmounts
    return () => {
      // Cancel any pending filter requests on unmount
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }

      // Mark component as unmounted to prevent state updates
      isMountedRef.current = false;

      // Reset filtering state
      isFilteringRef.current = false;
    };
  }, []);

  // Derived from the result key the filter effect already keeps; no second source of "current".
  const currentKey = resultKeyOf(filtersArray as BadgeKey[], debouncedQuery);
  const applied = filtersArray.length > 0 || debouncedQuery.trim() !== '';
  let listStatus: ListStatus;
  if (!applied) listStatus = 'ready';
  else if (result?.key === currentKey) listStatus = result.failed ? 'error' : 'ready';
  else if (engineFailed) listStatus = 'error';
  else if (result !== null) listStatus = 'refreshing';
  else listStatus = 'loading';

  useEffect(() => {
    engineRetryLockRef.current = false;
  }, [listStatus]);

  return {
    query,
    setQuery,
    filteredIndices,
    filters,
    setFilters: setStoreFilters,
    filterCounts,
    candidateCounts,
    candidateCountsFor,
    resultKey: result?.key ?? null,
    resultFailed: result?.failed ?? false,
    isFiltering,
    processingTime,
    clearFilters,
    totalCount,
    hasLoadedData: totalCount > 0,
    countsStatus,
    retryCounts,
    listStatus,
    retryEngines,
  };
}
