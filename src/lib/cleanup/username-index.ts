import type { StringColumnReader } from '@/lib/indexeddb/bitset';
import type { DateColumn } from '@/lib/indexeddb/date-column';
import { normalizeHandle } from './marks-db';
import type { QueueList } from './queue-lists';

interface TargetEntry {
  username: string;
  bytes: Uint8Array;
}

function fnv1a32(bytes: Uint8Array): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i]!;
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function buildTargetLookup(targetUsernames: ReadonlySet<string>): {
  byHash: Map<number, TargetEntry[]>;
  validLengths: Set<number>;
  uniqueCount: number;
} {
  const encoder = new TextEncoder();
  const seen = new Set<string>();
  const byHash = new Map<number, TargetEntry[]>();
  const validLengths = new Set<number>();

  for (const raw of targetUsernames) {
    const normalized = normalizeHandle(raw);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);

    const bytes = encoder.encode(normalized);
    validLengths.add(bytes.length);
    const hash = fnv1a32(bytes);
    const bucket = byHash.get(hash);
    const entry: TargetEntry = { username: normalized, bytes };
    if (bucket) {
      bucket.push(entry);
    } else {
      byHash.set(hash, [entry]);
    }
  }

  return { byHash, validLengths, uniqueCount: seen.size };
}

function matchSliceInBucket(
  bucket: readonly TargetEntry[],
  slice: Uint8Array,
  index: number,
  result: Map<string, number>
): void {
  for (const entry of bucket) {
    if (!result.has(entry.username) && bytesEqual(entry.bytes, slice)) {
      result.set(entry.username, index);
    }
  }
}

export function findEarliestTimestamp(column: DateColumn | null): number | null {
  if (!column || column.values.length === 0) return null;

  let earliest = Number.POSITIVE_INFINITY;
  const { values } = column;
  for (let i = 0; i < values.length; i++) {
    const value = values[i]!;
    if (value > 0 && value < earliest) {
      earliest = value;
    }
  }
  return Number.isFinite(earliest) ? earliest : null;
}

/**
 * Maps normalized lowercase usernames to their account row index in `reader`
 * using UTF-8 byte-length + FNV-1a 32-bit hash prefiltering over raw `Uint8Array`
 * slices so scanning 1M rows allocates zero strings.
 */
export function findIndicesForUsernames(
  reader: StringColumnReader,
  targetUsernames: ReadonlySet<string>
): Map<string, number> {
  const result = new Map<string, number>();
  const rowCount = reader.length;
  if (rowCount === 0 || targetUsernames.size === 0) {
    return result;
  }

  const { byHash, validLengths, uniqueCount } = buildTargetLookup(targetUsernames);
  if (uniqueCount === 0) return result;

  for (let i = 0; i < rowCount; i++) {
    const slice = reader.getBytes(i);
    if (!validLengths.has(slice.length)) continue;

    const bucket = byHash.get(fnv1a32(slice));
    if (!bucket) continue;

    matchSliceInBucket(bucket, slice, i, result);
    if (result.size === uniqueCount) break;
  }

  return result;
}

function ensureAscendingIndices(indices: readonly number[]): readonly number[] {
  for (let i = 1; i < indices.length; i++) {
    if (indices[i]! < indices[i - 1]!) {
      return [...indices].sort((a, b) => a - b);
    }
  }
  return indices;
}

export interface OrderedCandidate {
  index: number;
  /** The date the queue is ordered by, in Unix seconds. */
  dateSeconds: number | null;
}

/**
 * Two-pointer merge over ascending `accountIndices` and `dates.indices`.
 * By date, the dated come first (ties broken by `index`), then the undated in ascending `index`
 * order. `index` keeps everyone in ascending `index` order, dated or not.
 */
export function buildOrderedQueueCandidates(
  accountIndices: readonly number[],
  dates: DateColumn | null,
  order: QueueList['order'] = 'oldest'
): OrderedCandidate[] {
  const sortedIndices = ensureAscendingIndices(accountIndices);
  if (!dates || dates.indices.length === 0) {
    return sortedIndices.map(index => ({ index, dateSeconds: null }));
  }

  const dated: Array<{ index: number; dateSeconds: number }> = [];
  const undated: Array<{ index: number; dateSeconds: null }> = [];
  const dateIndices = dates.indices;
  const dateValues = dates.values;
  const dateLen = dateIndices.length;
  let datePtr = 0;

  for (let i = 0; i < sortedIndices.length; i++) {
    const accountIndex = sortedIndices[i]!;
    while (datePtr < dateLen && dateIndices[datePtr]! < accountIndex) {
      datePtr++;
    }
    if (datePtr < dateLen && dateIndices[datePtr] === accountIndex) {
      const ts = dateValues[datePtr]!;
      if (ts > 0) {
        dated.push({ index: accountIndex, dateSeconds: ts });
      } else {
        undated.push({ index: accountIndex, dateSeconds: null });
      }
      datePtr++;
    } else {
      undated.push({ index: accountIndex, dateSeconds: null });
    }
  }

  if (order === 'index') return [...dated, ...undated].sort((a, b) => a.index - b.index);
  const direction = order === 'newest' ? -1 : 1;
  dated.sort((a, b) => direction * (a.dateSeconds - b.dateSeconds) || a.index - b.index);
  return [...dated, ...undated];
}
