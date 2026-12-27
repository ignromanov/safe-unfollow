/**
 * Filter Worker - Runs IndexedDBFilterEngine off the main thread
 *
 * This worker handles all filter operations to keep the main thread responsive.
 * Uses Comlink for seamless async communication.
 *
 * @module filter-worker
 */

import * as Comlink from 'comlink';

import type { DateOrder, DateSorted, RowDateBadge } from '@/lib/filtering/date-sort';
import { IndexedDBFilterEngine } from '@/lib/filtering/IndexedDBFilterEngine';
import type { BadgeKey } from '@/core/types';
import type { ReadyMadeCounts, ReadyMadeId } from '@/lib/results/ready-made';

// Single engine instance per worker
let engineInstance: IndexedDBFilterEngine | null = null;
let isInitialized = false;

/**
 * Reset worker state (for testing purposes)
 */
export function resetWorkerState(): void {
  engineInstance = null;
  isInitialized = false;
}

/**
 * Filter Worker API exposed via Comlink
 * Exported for direct unit testing
 */
export const filterWorkerApi = {
  /**
   * Initialize the filter engine with file hash and account count
   */
  async initialize(fileHash: string, totalAccounts: number): Promise<void> {
    engineInstance = new IndexedDBFilterEngine();
    await engineInstance.init(fileHash, totalAccounts);
    isInitialized = true;
  },

  /**
   * Check if the worker is initialized
   */
  isReady(): boolean {
    return isInitialized && engineInstance !== null;
  },

  /**
   * Filter accounts by search query and badge filters
   * Returns array of matching account indices
   */
  async filterToIndices(query: string, filters: string[]): Promise<number[]> {
    if (!engineInstance) {
      throw new Error('[FilterWorker] Engine not initialized');
    }
    return engineInstance.filterToIndices(query, filters as BadgeKey[]);
  },

  /**
   * Get badge statistics (counts per badge type)
   */
  async getStats(): Promise<Record<BadgeKey, number>> {
    if (!engineInstance) {
      throw new Error('[FilterWorker] Engine not initialized');
    }
    return engineInstance.getStats();
  },

  /**
   * Per-option counts against the live selection. Same reason as getStats: the
   * bitsets are resident here, and shipping them to the main thread to count
   * them would move ~125 KB per badge per selection change.
   */
  async candidateCounts(filters: string[]): Promise<Record<BadgeKey, number>> {
    if (!engineInstance) {
      throw new Error('[FilterWorker] Engine not initialized');
    }
    return engineInstance.candidateCounts(filters as BadgeKey[]);
  },

  /** Sizes of the ready-made lists this export can offer. `now` is Unix milliseconds. */
  async readyMadeCounts(now: number): Promise<ReadyMadeCounts> {
    if (!engineInstance) {
      throw new Error('[FilterWorker] Engine not initialized');
    }
    return engineInstance.readyMadeCounts(now);
  },

  /** The accounts of one ready-made list that match the search. */
  async readyMadeToIndices(id: ReadyMadeId, query: string, now: number): Promise<number[]> {
    if (!engineInstance) {
      throw new Error('[FilterWorker] Engine not initialized');
    }
    return engineInstance.readyMadeToIndices(id, query, now);
  },

  /** Whether any row of the list shows a date (null: every account in the file) */
  async hasDates(indices: Uint32Array | null): Promise<boolean> {
    if (!engineInstance) {
      throw new Error('[FilterWorker] Engine not initialized');
    }
    return engineInstance.hasDates(indices);
  },

  /** The list in the order of the dates on its rows (null: every account in the file) */
  async sortByDate(
    indices: Uint32Array | null,
    order: DateOrder,
    by: RowDateBadge | null = null
  ): Promise<DateSorted> {
    if (!engineInstance) {
      throw new Error('[FilterWorker] Engine not initialized');
    }
    const sorted = await engineInstance.sortByDate(indices, order, by);
    return Comlink.transfer(sorted, [sorted.indices.buffer]);
  },

  /**
   * Reset the engine (clear caches and state)
   */
  reset(): void {
    if (engineInstance) {
      engineInstance.reset();
    }
    isInitialized = false;
  },

  /**
   * Dispose of the engine instance
   */
  dispose(): void {
    if (engineInstance) {
      engineInstance.clear();
      engineInstance = null;
    }
    isInitialized = false;
  },
};

// Export type for use in the hook
export type FilterWorkerApi = typeof filterWorkerApi;

// Expose the API via Comlink only in worker environment
// Check for postMessage which exists in real workers and @vitest/web-worker
// but not when imported directly in Node/test for unit testing
const isWorkerContext = typeof self !== 'undefined' && typeof self.postMessage === 'function';

if (isWorkerContext) {
  Comlink.expose(filterWorkerApi);
}
