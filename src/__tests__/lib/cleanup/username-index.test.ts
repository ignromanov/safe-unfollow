import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  buildOrderedQueueCandidates,
  findEarliestTimestamp,
  findIndicesForUsernames,
} from '@/lib/cleanup/username-index';
import { StringColumnBuilder, StringColumnReader } from '@/lib/indexeddb/bitset';
import type { DateColumn } from '@/lib/indexeddb/date-column';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';

function makeReader(values: readonly string[]): StringColumnReader {
  const builder = new StringColumnBuilder();
  for (const v of values) {
    builder.push(v);
  }
  const { data, offsets } = builder.build();
  return new StringColumnReader(data, offsets);
}

describe('username-index', () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    await indexedDBService.clearFile('username-index-test-hash').catch(() => {});
    indexedDBService.clearCaches();
  });

  describe('StringColumnReader.getBytes', () => {
    it('returns raw UTF-8 slices matching TextEncoder output', () => {
      const reader = makeReader(['alice', 'build.jason_23', 'игнат_café']);
      const encoder = new TextEncoder();

      expect(Array.from(reader.getBytes(0))).toEqual(Array.from(encoder.encode('alice')));
      expect(Array.from(reader.getBytes(1))).toEqual(Array.from(encoder.encode('build.jason_23')));
      expect(Array.from(reader.getBytes(2))).toEqual(Array.from(encoder.encode('игнат_café')));
    });
  });

  describe('findEarliestTimestamp', () => {
    it('returns null for null or empty DateColumn', () => {
      expect(findEarliestTimestamp(null)).toBeNull();
      expect(
        findEarliestTimestamp({
          indices: new Uint32Array(0),
          values: new Uint32Array(0),
        })
      ).toBeNull();
    });

    it('finds the smallest timestamp across unsorted values', () => {
      const column: DateColumn = {
        indices: new Uint32Array([1, 4, 9, 15]),
        values: new Uint32Array([1_700_500_000, 1_610_000_000, 1_690_000_000, 1_610_000_000]),
      };

      expect(findEarliestTimestamp(column)).toBe(1_610_000_000);
    });
  });

  describe('findIndicesForUsernames', () => {
    it('returns empty Map for empty reader or empty target set', () => {
      const emptyReader = makeReader([]);
      const reader = makeReader(['alice', 'bob']);

      expect(findIndicesForUsernames(emptyReader, new Set(['alice'])).size).toBe(0);
      expect(findIndicesForUsernames(reader, new Set()).size).toBe(0);
    });

    it('matches ASCII, dots/underscores, and UTF-8 multibyte usernames while omitting non-existent handles', () => {
      const reader = makeReader([
        'alpha',
        'build.jason_23',
        '_underscore.end_',
        'café_münchen',
        'игнат_23',
        '東京_creator',
      ]);

      const found = findIndicesForUsernames(
        reader,
        new Set([
          'alpha',
          '@Build.Jason_23 ',
          '_underscore.end_',
          'café_münchen',
          'игнат_23',
          '東京_creator',
          'missing_handle',
          'alpha_extra',
        ])
      );

      expect(found.size).toBe(6);
      expect(found.get('alpha')).toBe(0);
      expect(found.get('build.jason_23')).toBe(1);
      expect(found.get('_underscore.end_')).toBe(2);
      expect(found.get('café_münchen')).toBe(3);
      expect(found.get('игнат_23')).toBe(4);
      expect(found.get('東京_creator')).toBe(5);
      expect(found.has('missing_handle')).toBe(false);
    });

    it('scans 50,000 rows rapidly with zero TextDecoder.decode calls', () => {
      const names = Array.from({ length: 50_000 }, (_, i) => `account.handle_${i}`);
      const reader = makeReader(names);

      const decodeSpy = vi.spyOn(TextDecoder.prototype, 'decode');
      const targets = new Set([
        'account.handle_0',
        'account.handle_12345',
        'account.handle_49999',
        'definitely_not_present',
      ]);

      const start = performance.now();
      const result = findIndicesForUsernames(reader, targets);
      const elapsedMs = performance.now() - start;

      expect(decodeSpy).not.toHaveBeenCalled();
      expect(result.get('account.handle_0')).toBe(0);
      expect(result.get('account.handle_12345')).toBe(12_345);
      expect(result.get('account.handle_49999')).toBe(49_999);
      expect(result.has('definitely_not_present')).toBe(false);
      expect(elapsedMs).toBeLessThan(500);
    });
  });

  describe('buildOrderedQueueCandidates', () => {
    it('sorts dated items oldest-first, breaks timestamp ties by index, and places undated items last in index order', () => {
      const notFollowingBackIndices = [1, 3, 5, 8, 10, 12];
      // Notice index 0 and 6 are in followingDates (e.g., mutuals), not in notFollowingBackIndices
      const followingDates: DateColumn = {
        indices: new Uint32Array([0, 3, 5, 6, 8, 12]),
        values: new Uint32Array([
          1_500_000_000, // idx 0 (ignored, not in NFB)
          1_650_000_000, // idx 3
          1_600_000_000, // idx 5 (oldest NFB)
          1_550_000_000, // idx 6 (ignored, not in NFB)
          1_650_000_000, // idx 8 (ties with idx 3)
          1_620_000_000, // idx 12
        ]),
      };

      const ordered = buildOrderedQueueCandidates(notFollowingBackIndices, followingDates);

      expect(ordered).toEqual([
        { index: 5, dateSeconds: 1_600_000_000 },
        { index: 12, dateSeconds: 1_620_000_000 },
        { index: 3, dateSeconds: 1_650_000_000 },
        { index: 8, dateSeconds: 1_650_000_000 },
        { index: 1, dateSeconds: null },
        { index: 10, dateSeconds: null },
      ]);
    });

    const DATES: DateColumn = {
      indices: new Uint32Array([2, 5, 7]),
      values: new Uint32Array([100, 300, 200]),
    };

    it('puts the newest first and the undated last', () => {
      expect(buildOrderedQueueCandidates([2, 4, 5, 7], DATES, 'newest')).toEqual([
        { index: 5, dateSeconds: 300 },
        { index: 7, dateSeconds: 200 },
        { index: 2, dateSeconds: 100 },
        { index: 4, dateSeconds: null },
      ]);
    });

    it('keeps the order of the list', () => {
      expect(buildOrderedQueueCandidates([7, 4, 2, 5], DATES, 'index')).toEqual([
        { index: 2, dateSeconds: 100 },
        { index: 4, dateSeconds: null },
        { index: 5, dateSeconds: 300 },
        { index: 7, dateSeconds: 200 },
      ]);
    });

    it('returns all items undated in ascending index order when followingDates is null', () => {
      expect(buildOrderedQueueCandidates([2, 7, 9], null)).toEqual([
        { index: 2, dateSeconds: null },
        { index: 7, dateSeconds: null },
        { index: 9, dateSeconds: null },
      ]);
    });
  });

  describe('IndexedDBService.getUsernameReader and getDateColumn', () => {
    it('exposes public getUsernameReader and getDateColumn getters on IndexedDBService', async () => {
      const hash = 'username-index-test-hash';
      expect(await indexedDBService.getUsernameReader(hash)).toBeNull();
      expect(await indexedDBService.getDateColumn(hash, 'following')).toBeNull();

      await indexedDBService.storeAllAccounts(
        hash,
        [
          {
            username: 'First.User',
            badges: { following: 1_680_000_000, notFollowingBack: true },
          },
          {
            username: 'Second_User',
            badges: { following: 1_620_000_000, notFollowingBack: true },
          },
        ],
        { following: 'utc' }
      );

      const reader = await indexedDBService.getUsernameReader(hash);
      const dateCol = await indexedDBService.getDateColumn(hash, 'following');

      expect(reader).not.toBeNull();
      expect(reader?.length).toBe(2);
      expect(findIndicesForUsernames(reader!, new Set(['second_user'])).get('second_user')).toBe(1);
      expect(findEarliestTimestamp(dateCol)).toBe(1_620_000_000);
    });
  });
});
