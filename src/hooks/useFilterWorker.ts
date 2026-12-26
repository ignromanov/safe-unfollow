/**
 * useFilterWorker - Hook for filter operations via Web Worker
 *
 * Runs IndexedDBFilterEngine in a Web Worker to keep main thread responsive.
 * Uses Comlink for seamless async communication.
 *
 * @module useFilterWorker
 */

import { useRef, useEffect, useCallback, useState } from 'react';
import * as Comlink from 'comlink';

import type { FilterWorkerApi } from '@/workers/filter-worker';
import type { BadgeKey } from '@/core/types';
import type { DateOrder, RowDateBadge } from '@/lib/filtering/date-sort';
import { logger } from '@/lib/logger';
import type { ReadyMadeCounts, ReadyMadeId } from '@/lib/results/ready-made';

/**
 * How long to wait for the worker to answer before declaring it dead.
 *
 * A worker whose script fails to load never replies to the message Comlink
 * posted, so nothing rejects the pending call. Generous enough that a cold
 * IndexedDB open on a slow phone is not mistaken for a dead worker.
 */
export const FILTER_WORKER_INIT_TIMEOUT_MS = 15_000;

interface UseFilterWorkerOptions {
  fileHash: string | null;
  totalAccounts: number;
}

interface UseFilterWorkerResult {
  /** Filter accounts by query and badge filters */
  filterToIndices: (query: string, filters: Set<BadgeKey>) => Promise<number[]>;
  /** Get badge statistics */
  getStats: () => Promise<Record<BadgeKey, number>>;
  /**
   * Per-option counts against the live selection.
   *
   * `null`, not `{}`, when the worker cannot answer: `{}[badge] ?? 0` is `0`,
   * and `0` is a legitimate value here — it is what the surface reads to
   * disable an option. An absent measurement and a measured zero must not
   * render alike, which is why this does not copy `getStats` above.
   */
  candidateCounts: (filters: Set<BadgeKey>) => Promise<Record<BadgeKey, number> | null>;
  /** Sizes of the ready-made lists. `null` when the worker cannot answer, as in `candidateCounts`. */
  readyMadeCounts: (now: number) => Promise<ReadyMadeCounts | null>;
  /** The accounts of one ready-made list that match the query */
  readyMadeToIndices: (id: ReadyMadeId, query: string, now: number) => Promise<number[]>;
  /** Whether any account of the list (null: the whole file) shows a date in its row */
  hasDates: (indices: number[] | null) => Promise<boolean>;
  /** The list (null: the whole file) by the date in its rows, with the number that have one */
  sortByDate: (
    indices: number[] | null,
    order: DateOrder,
    by?: RowDateBadge | null
  ) => Promise<{ indices: number[]; dated: number }>;
  /** Whether the worker is initialized and ready */
  isReady: boolean;
  /** Whether the worker failed to initialize */
  hasError: boolean;
  /** Error message if initialization failed */
  error: string | null;
  /** Run initialization again (the reader's retry after a failed or stalled init). */
  retry: () => void;
}

/** A list as the worker takes it: moved rather than copied, as it can hold a million positions. */
function toTransfer(indices: number[] | null): Uint32Array | null {
  if (indices === null) return null;
  const packed = Uint32Array.from(indices);
  return Comlink.transfer(packed, [packed.buffer]);
}

/**
 * Hook for running filter operations in a Web Worker
 *
 * @param options - Configuration options
 * @returns Filter methods and status
 */
export function useFilterWorker(options: UseFilterWorkerOptions): UseFilterWorkerResult {
  const { fileHash, totalAccounts } = options;

  const workerRef = useRef<Worker | null>(null);
  const apiRef = useRef<Comlink.Remote<FilterWorkerApi> | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // Initialize worker when fileHash changes
  useEffect(() => {
    // Skip if no file hash or no accounts
    if (!fileHash || totalAccounts === 0) {
      setIsReady(false);
      return;
    }

    // Clean up previous worker if exists
    if (workerRef.current) {
      apiRef.current?.dispose();
      workerRef.current.terminate();
      workerRef.current = null;
      apiRef.current = null;
    }

    let isActive = true;
    // A retry starts clean: a stale error would keep the fallback engine in charge.
    setError(null);

    const initWorker = async () => {
      let timeoutId: ReturnType<typeof setTimeout> | undefined;

      try {
        // Create new worker
        const worker = new Worker(new URL('../workers/filter-worker.ts', import.meta.url), {
          type: 'module',
        });

        workerRef.current = worker;
        const api = Comlink.wrap<FilterWorkerApi>(worker);
        apiRef.current = api;

        // A worker whose script fails to load never answers the message Comlink
        // posts, so `initialize` alone would stay pending forever and the catch
        // below would never run. Both races turn that silence into a rejection:
        // the error event covers a script that fails to load or throws at the
        // top level, the timeout covers a worker that simply stops answering.
        const loadFailure = new Promise<never>((_, reject) => {
          worker.addEventListener('error', event => {
            const message = (event as ErrorEvent).message;
            reject(new Error(message || 'Filter worker failed to load'));
          });
        });
        const initTimeout = new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => {
            reject(
              new Error(
                `Filter worker did not initialize within ${FILTER_WORKER_INIT_TIMEOUT_MS}ms`
              )
            );
          }, FILTER_WORKER_INIT_TIMEOUT_MS);
        });

        // Initialize the engine in the worker
        await Promise.race([api.initialize(fileHash, totalAccounts), loadFailure, initTimeout]);

        if (isActive) {
          setIsReady(true);
          setError(null);
        }
      } catch (err) {
        logger.error('[useFilterWorker] Failed to initialize worker:', err);
        if (isActive) {
          setError(err instanceof Error ? err.message : 'Worker initialization failed');
          setIsReady(false);
        }
      } finally {
        clearTimeout(timeoutId);
      }
    };

    initWorker();

    // Cleanup on unmount or when dependencies change
    return () => {
      isActive = false;
      if (apiRef.current) {
        apiRef.current.dispose();
        apiRef.current = null;
      }
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
      setIsReady(false);
    };
    // The count belongs to the file and arrives with its hash, so it is not a reason to
    // restart the worker. useFilterWorker.test.ts pins that.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileHash, attempt]);

  const retry = useCallback(() => setAttempt(n => n + 1), []);

  // Filter method that delegates to worker
  const filterToIndices = useCallback(
    async (query: string, filters: Set<BadgeKey>): Promise<number[]> => {
      if (!apiRef.current) {
        // Return empty array if worker not ready (will use fallback)
        return [];
      }

      try {
        // Convert Set to Array for transfer (Sets can't be transferred)
        const filtersArray = Array.from(filters);
        return await apiRef.current.filterToIndices(query, filtersArray);
      } catch (err) {
        logger.error('[useFilterWorker] Filter operation failed:', err);
        throw err;
      }
    },
    []
  );

  // Get stats method that delegates to worker
  const getStats = useCallback(async (): Promise<Record<BadgeKey, number>> => {
    if (!apiRef.current) {
      return {} as Record<BadgeKey, number>;
    }

    try {
      return await apiRef.current.getStats();
    } catch (err) {
      logger.error('[useFilterWorker] getStats failed:', err);
      throw err;
    }
  }, []);

  // Contextual counts. Unlike getStats this resolves null rather than {} when
  // the worker is absent or throws — see the interface note.
  const candidateCounts = useCallback(
    async (filters: Set<BadgeKey>): Promise<Record<BadgeKey, number> | null> => {
      if (!apiRef.current) {
        return null;
      }

      try {
        return await apiRef.current.candidateCounts(Array.from(filters));
      } catch (err) {
        logger.error('[useFilterWorker] candidateCounts failed:', err);
        return null;
      }
    },
    []
  );

  const readyMadeCounts = useCallback(async (now: number): Promise<ReadyMadeCounts | null> => {
    if (!apiRef.current) {
      return null;
    }

    try {
      return await apiRef.current.readyMadeCounts(now);
    } catch (err) {
      logger.error('[useFilterWorker] readyMadeCounts failed:', err);
      return null;
    }
  }, []);

  const readyMadeToIndices = useCallback(
    async (id: ReadyMadeId, query: string, now: number): Promise<number[]> => {
      if (!apiRef.current) {
        return [];
      }

      try {
        return await apiRef.current.readyMadeToIndices(id, query, now);
      } catch (err) {
        logger.error('[useFilterWorker] readyMadeToIndices failed:', err);
        throw err;
      }
    },
    []
  );

  const hasDates = useCallback(async (indices: number[] | null): Promise<boolean> => {
    if (!apiRef.current) throw new Error('Filter worker is not ready');
    return apiRef.current.hasDates(toTransfer(indices));
  }, []);

  const sortByDate = useCallback(
    async (indices: number[] | null, order: DateOrder, by: RowDateBadge | null = null) => {
      if (!apiRef.current) throw new Error('Filter worker is not ready');
      const sorted = await apiRef.current.sortByDate(toTransfer(indices), order, by);
      return { indices: Array.from(sorted.indices), dated: sorted.dated };
    },
    []
  );

  return {
    filterToIndices,
    getStats,
    candidateCounts,
    readyMadeCounts,
    readyMadeToIndices,
    hasDates,
    sortByDate,
    isReady,
    hasError: error !== null,
    error,
    retry,
  };
}
