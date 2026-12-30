/**
 * IndexedDB Service v2 - High-level API for optimized columnar storage
 *
 * Features:
 * - Chunked account ingestion with progress tracking
 * - Bitset-based badge storage for fast filtering
 * - Lazy loading support for virtualization
 * - Search index caching with TTL
 *
 * Store-specific logic is extracted into:
 * - stores/file-store.ts    (file metadata CRUD)
 * - stores/bitset-store.ts  (badge bitset operations)
 * - stores/search-store.ts  (search index persistence)
 * - cache-manager.ts        (in-memory caching)
 */

import type { AccountBadges, BadgeKey, DateSources, DateZones } from '@/core/types';
import { BitSet, StringColumnBuilder, StringColumnReader } from './bitset';
import { CacheManager } from './cache-manager';
import { buildDateColumn, forEachDateInRange, type DateColumn } from './date-column';
import {
  ALL_BADGES,
  CACHE_CONFIG,
  DB_CONFIG,
  STORES,
  STORE_CONFIGS,
  TIME_BASED_BADGES,
  type ColumnRecord,
  type DateColumnRecord,
  type FileMetadataRecord,
  type SearchIndexType,
} from './indexeddb-schema';
import {
  executeDelete,
  executeRead,
  executeWrite,
  getAllKeysFromIndex,
  waitForTransaction,
} from './transaction-helpers';
import * as fileStore from './stores/file-store';
import * as bitsetStore from './stores/bitset-store';
import * as searchStore from './stores/search-store';

export class IndexedDBService {
  private db: IDBDatabase | null = null;
  private initPromise: Promise<IDBDatabase> | null = null;
  private cache = new CacheManager();

  /**
   * Initialize database connection
   */
  private async init(): Promise<IDBDatabase> {
    if (this.db) return this.db;
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_CONFIG.name, DB_CONFIG.version);

      request.onerror = () => {
        // Reset so a later call retries with a fresh open() instead of replaying
        // this same rejection forever (open() itself may succeed next time).
        this.initPromise = null;
        reject(request.error);
      };
      request.onsuccess = () => {
        const db = request.result;
        // A delete or a newer-version open elsewhere asks every connection to close. One
        // that stays open blocks it — including Clear Data's own deleteDatabase fallback
        // from this very tab, which then reports a failure the reader cannot fix and stays
        // queued until the page unloads. Yield, forget the connection and its caches, and
        // let the next call open afresh.
        db.onversionchange = () => {
          db.close();
          if (this.db === db) {
            this.db = null;
            this.initPromise = null;
          }
          this.cache.clearCaches();
        };
        this.db = db;
        resolve(db);
      };

      // GH#24: without this handler, a version-change request blocked by another tab's
      // open connection never fires any event — init() hangs with no error and no
      // timeout. No artificial timeout is added alongside it: onblocked already fires
      // as soon as the browser detects the block, so a timer would only race a signal
      // we already have, and picking an arbitrary duration would either cut off a tab
      // that was about to close on its own or leave the user waiting regardless.
      // Known, accepted gap: the browser gives no way to cancel this request. If the
      // blocking tab closes later on its own, onsuccess can still fire for it after we've
      // already rejected and moved on, silently adopting a second connection as `this.db`.
      // Benign in practice (a retry finds a working connection either way) — not worth the
      // teardown complexity to close it out explicitly.
      request.onblocked = () => {
        this.initPromise = null;
        reject(
          new Error(
            'Database upgrade blocked: another tab has this app open. Close other tabs of this app and try again.'
          )
        );
      };

      request.onupgradeneeded = event => {
        const db = (event.target as IDBOpenDBRequest).result;

        // Create stores if they don't exist
        for (const [storeName, config] of Object.entries(STORE_CONFIGS)) {
          if (!db.objectStoreNames.contains(storeName)) {
            const store = db.createObjectStore(storeName, {
              keyPath: config.keyPath,
            });

            // Create indexes
            if (config.indexes) {
              for (const index of config.indexes) {
                store.createIndex(index.name, index.keyPath, index.options);
              }
            }
          }
        }
      };
    });

    return this.initPromise;
  }

  /**
   * Save file metadata
   *
   * GH#23: metadata and account data are separate transactions with no rollback
   * between them, so a record freshly written here starts `accountsComplete: false`
   * — "not yet confirmed" — until `storeAllAccounts` flips it.
   *
   * The default applies only to a hash with no record yet. Defaulting unconditionally
   * would demote a record written before this field existed: such a record has no
   * `accountsComplete` key at all, so a spread cannot carry a value through, and
   * `indexeddb-cache.ts` re-saves the record on every cache hit just to bump
   * `lastAccessed`. `getFileMetadata` reads an absent field as complete, so the two
   * halves of the contract would disagree and a legacy record would hide itself after
   * exactly one read. Legacy records are materialised as complete rather than left
   * absent, so the decision is recorded in the data instead of re-derived every read.
   */
  async saveFileMetadata(metadata: FileMetadataRecord): Promise<void> {
    const db = await this.init();
    let record = metadata;
    if (metadata.accountsComplete === undefined) {
      const existing = await fileStore.getFileMetadata(db, metadata.fileHash);
      record = {
        ...metadata,
        accountsComplete: existing ? existing.accountsComplete !== false : false,
      };
    }
    await fileStore.saveFileMetadata(db, record);
  }

  /**
   * Get file metadata
   *
   * GH#23: hides records whose account-data write never completed. Every real caller
   * (cache-hit check, sample-data idempotency check, filter engine) is asking "is this
   * file's data usable" — returning a record with no matching account data behind it
   * is wrong for all of them, not just the one that first reported the bug.
   *
   * Records with no `accountsComplete` field are treated as complete. Not because
   * they could not be orphans — they can: the two transactions were already split
   * before this fix, which is exactly what GH#23 is about, so genuine orphans predate
   * this field and this default hides none of them. The reason is that GH#22 changes
   * the cache-key derivation in this same change, so a pre-fix record is not looked up
   * under its old key again; treating it as incomplete would force a re-parse the new
   * key already forces, at the cost of a wrong answer for anyone whose key does survive.
   */
  async getFileMetadata(fileHash: string): Promise<FileMetadataRecord | null> {
    const db = await this.init();
    const record = await fileStore.getFileMetadata(db, fileHash);
    if (record && record.accountsComplete === false) {
      return null;
    }
    return record;
  }

  /** Remembers that the reader opened the results past the incomplete-list notice (GH#327). */
  async dismissIncompleteNotice(fileHash: string): Promise<void> {
    const db = await this.init();
    const existing = await fileStore.getFileMetadata(db, fileHash);
    if (existing?.incompleteNotice !== 'pending') return;
    await fileStore.saveFileMetadata(db, { ...existing, incompleteNotice: 'dismissed' });
  }

  /**
   * Mark a file's account data as durably present, so `getFileMetadata` stops
   * hiding it. No-op if metadata was never saved for this hash (e.g. `storeAllAccounts`
   * called directly, without a preceding `saveFileMetadata` — there is nothing to flip).
   */
  private async markAccountsComplete(
    db: IDBDatabase,
    fileHash: string,
    dateZones: DateZones
  ): Promise<void> {
    const existing = await fileStore.getFileMetadata(db, fileHash);
    if (!existing) return;
    await fileStore.saveFileMetadata(db, {
      ...existing,
      accountsComplete: true,
      datesStored: true,
      dateZones,
    });
  }

  /**
   * Store all accounts at once (optimized - build bitsets once, write once)
   */
  async storeAllAccounts(
    fileHash: string,
    accounts: AccountBadges[],
    dateSources: DateSources
  ): Promise<void> {
    const db = await this.init();

    // Build all columns
    const usernameBuilder = new StringColumnBuilder();
    const displayNameBuilder = new StringColumnBuilder();

    for (const account of accounts) {
      usernameBuilder.push(account.username.toLowerCase());
      displayNameBuilder.push(account.username);
    }

    const usernameColumn = usernameBuilder.build();
    const displayNameColumn = displayNameBuilder.build();

    // Build all bitsets at once. Read as a set, never positionally.
    const badges = ALL_BADGES;

    const bitsets = new Map<BadgeKey, { bitset: BitSet; count: number }>();

    // Initialize bitsets
    for (const badge of badges) {
      bitsets.set(badge, {
        bitset: new BitSet(accounts.length),
        count: 0,
      });
    }

    // Single pass through accounts to set all bits
    for (let i = 0; i < accounts.length; i++) {
      const account = accounts[i];
      if (!account) continue;

      for (const badge of badges) {
        if (account.badges[badge]) {
          const entry = bitsets.get(badge);
          if (entry) {
            entry.bitset.set(i);
            entry.count++;
          }
        }
      }
    }

    // Write everything in one transaction
    const tx = db.transaction([STORES.COLUMNS, STORES.BITSETS], 'readwrite');

    // Write columns
    const columnsStore = tx.objectStore(STORES.COLUMNS);

    await Promise.all([
      executeWrite(columnsStore, {
        fileHash,
        column: 'usernames',
        data: usernameColumn.data,
        offsets: usernameColumn.offsets,
        length: usernameColumn.length,
      }),
      executeWrite(columnsStore, {
        fileHash,
        column: 'displayNames',
        data: displayNameColumn.data,
        offsets: displayNameColumn.offsets,
        length: displayNameColumn.length,
      }),
    ]);

    // Date columns ride in the same transaction as the bitsets they annotate, so a
    // badge can never be stored without its dates or the reverse.
    // A column is stored only where its zone is known: a date read from both formats
    // has no single zone to display it in, so it is dropped rather than shown wrong.
    const datePromises: Promise<unknown>[] = [];
    const dateZones: DateZones = {};
    for (const badge of TIME_BASED_BADGES) {
      const source = dateSources[badge];
      const zone = source === 'utc' || source === 'local' ? source : undefined;
      const dates = zone ? buildDateColumn(accounts, badge) : null;
      if (!dates) {
        // A re-store does not clear the file first: an old positional column left
        // behind would put its dates on whichever accounts now sit at those indices.
        datePromises.push(executeDelete(columnsStore, [fileHash, `dates:${badge}`]));
        continue;
      }
      const record: DateColumnRecord = {
        fileHash,
        column: `dates:${badge}`,
        indices: dates.indices,
        values: dates.values,
        length: dates.indices.length,
      };
      datePromises.push(executeWrite(columnsStore, record));
      dateZones[badge] = zone;
    }
    await Promise.all(datePromises);

    // Write all bitsets
    const bitsetsStore = tx.objectStore(STORES.BITSETS);
    const bitsetPromises = Array.from(bitsets.entries()).map(([badge, { bitset, count }]) =>
      executeWrite(bitsetsStore, {
        fileHash,
        badge,
        data: bitset.toUint8Array(),
        accountCount: count,
      })
    );

    await Promise.all(bitsetPromises);

    // Wait for transaction to complete
    try {
      await waitForTransaction(tx);
    } catch (error) {
      // GH#23: this write failed after `saveFileMetadata` (if the caller made that call)
      // already committed in its own transaction — with no cleanup, that record would
      // survive as an orphan: `getFileMetadata` already hides it via `accountsComplete`,
      // but leaving it and any partial column/bitset rows behind would still leak
      // storage forever. Best-effort: drop everything for this hash so a retry starts
      // from a clean slate. Best-effort because a second failure here must not shadow
      // the original error — that's what the caller (and the user's error message)
      // needs to see.
      await this.clearFile(fileHash).catch(() => {});
      throw error;
    }

    // Nothing clears the in-memory caches on a write, so an absence cached before
    // this upload ("no date column") would hide the dates just stored until reload.
    this.clearCaches(fileHash);

    await this.markAccountsComplete(db, fileHash, dateZones);
  }

  /**
   * Read the cached lowercase username `StringColumnReader` for a file.
   */
  public async getUsernameReader(fileHash: string): Promise<StringColumnReader | null> {
    const cacheKey = `${fileHash}:usernames`;
    const cached = this.cache.columnCache.get(cacheKey);
    if (cached) return cached;

    const db = await this.init();
    const tx = db.transaction([STORES.COLUMNS], 'readonly');
    const store = tx.objectStore(STORES.COLUMNS);

    const column = await executeRead<ColumnRecord>(store, [fileHash, 'usernames']);
    if (!column) return null;

    if (!column.offsets) {
      throw new Error(`Column ${cacheKey} missing required offsets array`);
    }
    const reader = new StringColumnReader(column.data, column.offsets);
    this.cache.columnCache.set(cacheKey, reader);
    return reader;
  }

  /**
   * Read one badge's sparse date column (cached, absence included).
   */
  public async getDateColumn(fileHash: string, badge: BadgeKey): Promise<DateColumn | null> {
    const cacheKey = `${fileHash}:dates:${badge}`;
    const cached = this.cache.dateColumnCache.get(cacheKey);
    if (cached !== undefined) return cached;

    const db = await this.init();
    const store = db.transaction([STORES.COLUMNS], 'readonly').objectStore(STORES.COLUMNS);
    const record = await executeRead<DateColumnRecord>(store, [fileHash, `dates:${badge}`]);

    const column = record ? { indices: record.indices, values: record.values } : null;
    this.cache.dateColumnCache.set(cacheKey, column);
    return column;
  }

  /**
   * Replace `true` with the stored date for accounts in [start, end). Only a bit the
   * bitset already set is overwritten, so a date can never create a badge.
   */
  private async overlayDates(
    fileHash: string,
    accounts: AccountBadges[],
    start: number,
    end: number
  ): Promise<void> {
    const columns = await Promise.all(
      TIME_BASED_BADGES.map(
        async badge => [badge, await this.getDateColumn(fileHash, badge)] as const
      )
    );
    for (const [badge, column] of columns) {
      if (!column) continue;
      forEachDateInRange(column, start, end, (index, timestamp) => {
        const account = accounts[index - start];
        if (account && account.badges[badge] === true) {
          (account.badges as Record<string, number | true>)[badge] = timestamp;
        }
      });
    }
  }

  /**
   * Get accounts by index range (for virtualization)
   * Loads both usernames and badges for the specified range
   */
  async getAccountsByRange(fileHash: string, start: number, end: number): Promise<AccountBadges[]> {
    const reader = await this.getUsernameReader(fileHash);
    if (!reader) return [];

    // Get usernames for range
    const actualEnd = Math.min(end, reader.length);
    const usernames = reader.getRange(start, actualEnd);

    // Load bitsets in parallel (uses cache if already loaded). Collected into a
    // Map below, so order does not matter here either.
    const bitsetEntries = await Promise.all(
      ALL_BADGES.map(async badge => {
        const bitset = await this.getBadgeBitset(fileHash, badge);
        return [badge, bitset] as const;
      })
    );

    // Filter out null bitsets and create map
    const bitsets = new Map<BadgeKey, BitSet>();
    for (const [badge, bitset] of bitsetEntries) {
      if (bitset) {
        bitsets.set(badge, bitset);
      }
    }

    // Build account objects with badges
    const accounts: AccountBadges[] = usernames.map((username, localIndex) => {
      const globalIndex = start + localIndex;
      const badges: Record<string, number | true> = {};

      // Check each bitset for this account
      for (const [badge, bitset] of bitsets) {
        if (bitset.has(globalIndex)) {
          badges[badge] = true;
        }
      }

      return { username, badges: badges as AccountBadges['badges'] };
    });

    await this.overlayDates(fileHash, accounts, start, actualEnd);

    return accounts;
  }

  /**
   * Get badge bitset (with caching)
   */
  async getBadgeBitset(fileHash: string, badge: BadgeKey): Promise<BitSet | null> {
    const db = await this.init();
    return bitsetStore.getBadgeBitset(db, fileHash, badge, this.cache.bitsetCache);
  }

  /**
   * Get badge statistics (fast - from metadata)
   */
  async getBadgeStats(fileHash: string): Promise<Record<BadgeKey, number>> {
    const db = await this.init();
    return bitsetStore.getBadgeStats(db, fileHash);
  }

  /**
   * Save search index
   */
  async putSearchIndex(
    fileHash: string,
    type: SearchIndexType,
    key: string,
    bitset: BitSet
  ): Promise<void> {
    const db = await this.init();
    await searchStore.putSearchIndex(db, fileHash, type, key, bitset);
  }

  /**
   * Get search index
   */
  async getSearchIndex(
    fileHash: string,
    type: SearchIndexType,
    key: string
  ): Promise<BitSet | null> {
    const db = await this.init();
    return searchStore.getSearchIndex(db, fileHash, type, key);
  }

  /**
   * Clear all data for a file
   * Optimized: uses getAllKeys + batch delete instead of cursor-based deletion
   */
  async clearFile(fileHash: string): Promise<void> {
    const db = await this.init();
    const tx = db.transaction(Object.values(STORES), 'readwrite');

    // Clear from each store
    for (const storeName of Object.values(STORES)) {
      const store = tx.objectStore(storeName);

      if (storeName === STORES.FILES) {
        await executeDelete(store, fileHash);
      } else {
        // Use getAllKeys for batch deletion (much faster than cursor-based)
        const index = store.index('fileHash');
        const range = IDBKeyRange.only(fileHash);

        const keys = await getAllKeysFromIndex(index, range);
        // Delete all keys in batch (within same transaction)
        for (const key of keys) {
          store.delete(key);
        }
      }
    }

    // Clear caches
    this.clearCaches(fileHash);
  }

  /**
   * Clear in-memory caches
   */
  clearCaches(fileHash?: string): void {
    this.cache.clearCaches(fileHash);
  }

  /**
   * Get all files (for file picker/management)
   */
  async getAllFiles(): Promise<FileMetadataRecord[]> {
    const db = await this.init();
    return fileStore.getAllFiles(db);
  }

  /**
   * Evict files whose `lastAccessed` is past the cache TTL (including orphaned
   * `accountsComplete: false` records hidden by `getFileMetadata` and records
   * with invalid/NaN timestamps).
   */
  async evictExpiredFiles(now: number = Date.now()): Promise<number> {
    const files = await this.getAllFiles();
    const maxAge = CACHE_CONFIG.FILE_CACHE_DAYS * 24 * 60 * 60 * 1000;
    const expired = files.filter(file => !(now - file.lastAccessed <= maxAge));
    for (const file of expired) {
      await this.clearFile(file.fileHash);
    }
    return expired.length;
  }
}

// Export singleton instance
export const indexedDBService = new IndexedDBService();
