/**
 * IndexedDB Schema v2 - Optimized columnar storage with bitsets
 *
 * Architecture:
 * - files: File metadata and cache registry
 * - columns: Columnar account data (usernames as packed strings)
 * - bitsets: Badge presence stored as typed arrays
 * - timestamps: Sparse timestamp storage for time-based badges
 * - indexes: Search index cache (prefix/trigram bitsets)
 */

import { FILE_SPECS } from '@/core/parsers/instagram-file-specs';
import type {
  BadgeKey,
  DateZones,
  FileDiscovery,
  FileMetadata,
  RelationshipSkew,
} from '@/core/types';

export const DB_CONFIG = {
  name: 'instagram-tracker-v2',
  version: 2,
} as const;

export const STORES = {
  FILES: 'files',
  COLUMNS: 'columns',
  BITSETS: 'bitsets',
  TIMESTAMPS: 'timestamps',
  INDEXES: 'indexes',
} as const;

// Store definitions for IDB initialization
export interface StoreConfig {
  keyPath: string | string[];
  indexes?: Array<{
    name: string;
    keyPath: string | string[];
    options?: IDBIndexParameters;
  }>;
}

export const STORE_CONFIGS: Record<string, StoreConfig> = {
  [STORES.FILES]: {
    keyPath: 'fileHash',
    indexes: [
      { name: 'lastAccessed', keyPath: 'lastAccessed' },
      { name: 'version', keyPath: 'version' },
    ],
  },
  [STORES.COLUMNS]: {
    keyPath: ['fileHash', 'column'],
    indexes: [{ name: 'fileHash', keyPath: 'fileHash' }],
  },
  [STORES.BITSETS]: {
    keyPath: ['fileHash', 'badge'],
    indexes: [{ name: 'fileHash', keyPath: 'fileHash' }],
  },
  [STORES.TIMESTAMPS]: {
    keyPath: ['fileHash', 'username'],
    indexes: [{ name: 'fileHash', keyPath: 'fileHash' }],
  },
  [STORES.INDEXES]: {
    keyPath: ['fileHash', 'type', 'key'],
    indexes: [
      { name: 'fileHash', keyPath: 'fileHash' },
      { name: 'expiresAt', keyPath: 'expiresAt' },
    ],
  },
};

// ===== Type Definitions =====

/**
 * File metadata for IndexedDB storage layer.
 * Uses explicit field names (fileName, fileSize) for clarity in storage.
 * All fields required except processingTime (validated before save).
 *
 * Related: FileMetadata in @/core/types.ts (UI layer, optional fields)
 */
export interface FileMetadataRecord {
  fileHash: string;
  fileName: string;
  fileSize: number;
  uploadDate: Date;
  accountCount: number;
  lastAccessed: number;
  version: number;
  processingTime?: number;
  /**
   * Commit marker for the account-data write (GH#23). `saveFileMetadata` and
   * `storeAllAccounts` are separate IndexedDB transactions with no rollback between
   * them — if the account-data write fails (or the tab closes) after metadata already
   * landed, this flag is what stops the orphaned record from being read back as a
   * finished upload. `false` until `storeAllAccounts` confirms the account data is in;
   * absent (undefined) on records written before this field existed. Those are treated
   * as complete — see `IndexedDBService.getFileMetadata` for the reasoning, and note it
   * is NOT that they cannot be orphans. They can: the split predates this fix, which is
   * what GH#23 is about.
   */
  accountsComplete?: boolean;
  /**
   * True once `storeAllAccounts` committed this upload's date columns (GH#285),
   * including the case where the export carried no dates and none were written:
   * "dates were looked for" is the fact, not "dates exist". It is not the
   * displayability marker: `dateZones` is.
   *
   * Stored here because it must outlive the parse. `/results` is reached long
   * after `ParseResult` is gone — a returning visitor never re-parses — so this
   * record is the only place that can tell a file stored before date columns
   * existed (absent: no dates, render exactly as before) from one stored after.
   * No DB version bump: the date columns reuse the `columns` store, whose keyPath
   * accepts any column name.
   */
  datesStored?: boolean;
  /**
   * Present ⇔ written by GH#285 PR-2 or later. `dateZones[b]` present ⇔ a `dates:<b>`
   * column was stored, and the value is the zone its day must be read in.
   * `{}` = dates were looked for and none were storable in a single known zone.
   * Unlike `datesStored`, this is what says whether a date may be displayed.
   */
  dateZones?: DateZones;
  /**
   * True when this upload's follow-requests file was found and could not be read,
   * so its follow-request badges are short or empty (GH#41). See
   * `ParseResult.followRequestsUnreadable`.
   *
   * Stored here because it must outlive the parse. `/results` is reached long
   * after `ParseResult` is gone — a returning visitor never re-parses at all —
   * and this store is the only place the upload's facts survive that gap. Thread
   * it through the live parse alone and the caveat appears once and vanishes on
   * the next visit, leaving the returning user with exactly the silent wrong
   * answer this field exists to prevent.
   *
   * Optional, and absent means "no caveat" — the same default `accountsComplete`
   * takes above, for the same documented reason: GH#22 changed the cache-key
   * derivation, so records written before this field existed are not looked up
   * under their old key again. No DB version bump: object stores here are
   * schemaless (GH#23).
   */
  followRequestsUnreadable?: boolean;
  /**
   * Non-request optional badges whose file was found in this upload and could
   * not be read, so their counts may be empty or too low (GH#117). See
   * `ParseResult.unreadableOptionalBadges`.
   *
   * Stored here for the same reason as `followRequestsUnreadable`: `/results`
   * outlives the parse, and a returning visitor never re-parses. Optional and
   * absent when empty (or on records written before this field existed) so old
   * records stay quiet and no DB version bump is needed.
   */
  unreadableOptionalBadges?: BadgeKey[];
  /**
   * Which required relationship file this upload appears to have been missing
   * part of, because a date range was chosen when the export was requested.
   * See `ParseResult.truncatedRelationshipFile`.
   *
   * Stored for the same reason as the field above and with the same defaults:
   * `/results` outlives the parse, a returning visitor never re-parses, and an
   * absent value means no caveat. Records written before this field existed
   * therefore show nothing, which is the safe direction — the alternative is
   * accusing an untruncated export.
   *
   * No DB version bump, for the reason documented above: these object stores
   * are schemaless (GH#23).
   *
   * The value set widened on 2026-08-25 and still needs no bump, for the same
   * reason: records already in the store hold `followers`, `following` or
   * nothing, all three of which the reader still handles — absent is read as
   * `not-applicable`, which is what an old record actually tells us. Nothing
   * migrates and nothing is lost, which matters more here than usual: the
   * truncation caveat fires on roughly a quarter of parses, and those readers
   * reach `/results` from this record without ever re-parsing.
   */
  truncatedRelationshipFile?: RelationshipSkew;
  /**
   * How many follower records this upload held that could not be read. Comparing
   * two exports needs it: a follower we failed to read looks like one who left.
   *
   * Unlike the caveats above, absent does not mean "nothing wrong". It means the
   * record was written before this field existed, so nobody knows; `0` is the
   * measured clean answer.
   */
  followersUnreadableCount?: number;
  /**
   * True when two folders of the archive supplied the same relationship file, so
   * it may mix two exports (GH#160). See `FileDiscovery.duplicateRelationshipShards`.
   * Absent means unknown, and `false` means checked, as for the field above.
   */
  duplicateRelationshipShards?: boolean;
}

// ===== Conversion Utilities =====

/**
 * Convert UI FileMetadata to storage FileMetadataRecord.
 * Throws if required fields are missing.
 */
export function toFileMetadataRecord(
  meta: FileMetadata & { fileHash: string }
): FileMetadataRecord {
  if (!meta.fileHash) throw new Error('fileHash is required');
  if (meta.accountCount === undefined) throw new Error('accountCount is required');

  return {
    fileHash: meta.fileHash,
    fileName: meta.name,
    fileSize: meta.size,
    uploadDate: meta.uploadDate,
    accountCount: meta.accountCount,
    lastAccessed: meta.lastAccessed ?? Date.now(),
    version: meta.version ?? 1,
    processingTime: meta.processingTime,
  };
}

/**
 * Convert storage FileMetadataRecord to UI FileMetadata.
 */
export function fromFileMetadataRecord(record: FileMetadataRecord): FileMetadata {
  return {
    name: record.fileName,
    size: record.fileSize,
    uploadDate: record.uploadDate,
    fileHash: record.fileHash,
    accountCount: record.accountCount,
    lastAccessed: record.lastAccessed,
    version: record.version,
    processingTime: record.processingTime,
  };
}

/** The name the followers parser reports its file under in `FileDiscovery.files`. */
const FOLLOWERS_FILE_NAME = FILE_SPECS.find(spec => spec.badgeKey === 'followers')?.name;

/**
 * Extracts the persisted caveat fields from a `ParseResult` so both writers
 * (`parse-worker.ts` and `parse-orchestration.ts`) store the exact same shape.
 * `unreadableOptionalBadges` is omitted when empty so quiet records carry no
 * extra key. The two facts from `discovery` are omitted only when the parser did
 * not report them: `0` and `false` are answers and are stored.
 */
export function buildUploadCaveatsMetadata(source: {
  followRequestsUnreadable: boolean;
  unreadableOptionalBadges?: readonly BadgeKey[];
  truncatedRelationshipFile: RelationshipSkew;
  discovery: FileDiscovery;
}): Pick<
  FileMetadataRecord,
  | 'followRequestsUnreadable'
  | 'unreadableOptionalBadges'
  | 'truncatedRelationshipFile'
  | 'followersUnreadableCount'
  | 'duplicateRelationshipShards'
> {
  const { duplicateRelationshipShards, files } = source.discovery;
  const followersUnreadableCount = files.find(
    file => file.name === FOLLOWERS_FILE_NAME
  )?.unreadableItemCount;

  return {
    followRequestsUnreadable: source.followRequestsUnreadable,
    ...(source.unreadableOptionalBadges?.length
      ? { unreadableOptionalBadges: [...source.unreadableOptionalBadges] }
      : {}),
    truncatedRelationshipFile: source.truncatedRelationshipFile,
    ...(followersUnreadableCount === undefined ? {} : { followersUnreadableCount }),
    ...(duplicateRelationshipShards === undefined ? {} : { duplicateRelationshipShards }),
  };
}

export interface ColumnRecord {
  fileHash: string;
  column: 'usernames' | 'displayNames' | 'hrefs';
  data: Uint8Array; // Packed data buffer
  offsets: Uint32Array; // Offset table for variable-length data (required)
  length: number; // Number of entries
}

/**
 * Sparse date column for one time-based badge, stored in the `columns` store
 * under `dates:<badge>`. `indices` are ascending account positions and `values`
 * the parallel Unix-seconds timestamps; see `date-column.ts`.
 */
export interface DateColumnRecord {
  fileHash: string;
  column: `dates:${BadgeKey}`;
  indices: Uint32Array;
  values: Uint32Array;
  length: number; // Member count
}

export interface BitsetRecord {
  fileHash: string;
  badge: BadgeKey;
  data: Uint8Array; // Bitset as Uint8Array
  accountCount: number; // Quick stats
}

export interface TimestampRecord {
  fileHash: string;
  username: string;
  following?: number;
  followers?: number;
  pending?: number;
  permanent?: number;
  restricted?: number;
  close?: number;
  unfollowed?: number;
  dismissed?: number;
}

export type SearchIndexType = 'prefix' | 'trigram';

export interface SearchIndexRecord {
  fileHash: string;
  type: SearchIndexType;
  key: string; // prefix/trigram string
  data: Uint8Array; // Bitset
  createdAt: number;
  expiresAt: number; // TTL for eviction
}

/**
 * How each badge is stored: time-based badges carry a Unix timestamp, boolean
 * badges carry `true`.
 *
 * The lists below are derived from this map rather than written out, and the
 * map is typed `Record<BadgeKey, ...>` so that a twelfth `BadgeKey` fails to
 * compile until it appears here. Without that, a new badge is simply absent
 * from every list: created nowhere, written nowhere, read nowhere, and empty
 * for every account with no error anywhere — which is the shape of GH#34.
 */
const BADGE_STORAGE: Record<BadgeKey, 'time' | 'boolean'> = {
  following: 'time',
  followers: 'time',
  pending: 'time',
  permanent: 'time',
  restricted: 'time',
  close: 'time',
  unfollowed: 'time',
  dismissed: 'time',
  mutuals: 'boolean',
  notFollowingBack: 'boolean',
  notFollowedBack: 'boolean',
};

// All supported badges, in declaration order
export const ALL_BADGES: BadgeKey[] = Object.keys(BADGE_STORAGE) as BadgeKey[];

// Badge keys that support timestamps
export const TIME_BASED_BADGES: BadgeKey[] = ALL_BADGES.filter(
  badge => BADGE_STORAGE[badge] === 'time'
);

// Badge keys that are boolean (computed)
export const BOOLEAN_BADGES: BadgeKey[] = ALL_BADGES.filter(
  badge => BADGE_STORAGE[badge] === 'boolean'
);

// Cache TTL configs
export const CACHE_CONFIG = {
  FILE_CACHE_DAYS: 7, // File data valid for 7 days
  INDEX_CACHE_DAYS: 3, // Search indexes valid for 3 days
  MAX_INDEX_ENTRIES: 10000, // Max cached search index entries
} as const;
