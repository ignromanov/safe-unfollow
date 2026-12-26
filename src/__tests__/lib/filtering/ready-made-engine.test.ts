import type { BadgeKey, DateZones } from '@/core/types';
import { IndexedDBFilterEngine } from '@/lib/filtering/IndexedDBFilterEngine';
import { BitSet } from '@/lib/indexeddb/bitset';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { hasSearchIndexes, smartSearch } from '@/lib/search-index';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/indexeddb/indexeddb-service');
vi.mock('@/lib/search-index');

const service = vi.mocked(indexedDBService);
const at = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 1000;
const NOW = new Date(2026, 11, 26, 12).getTime();

type Dates = Partial<Record<BadgeKey, Array<[index: number, seconds: number]>>>;

function given({
  bitsets,
  dates,
  zones,
}: {
  bitsets: Partial<Record<BadgeKey, number[]>>;
  dates: Dates;
  zones: DateZones | undefined;
}) {
  service.getBadgeBitset.mockImplementation(async (_hash, badge) => {
    const indices = bitsets[badge];
    return indices ? BitSet.fromIndices(indices) : null;
  });
  service.getDateColumn.mockImplementation(async (_hash, badge) => {
    const rows = dates[badge];
    return rows
      ? {
          indices: Uint32Array.from(rows, r => r[0]),
          values: Uint32Array.from(rows, r => r[1]),
        }
      : null;
  });
  service.getFileMetadata.mockResolvedValue({
    fileHash: 'h',
    fileName: 'x.zip',
    fileSize: 1,
    uploadDate: new Date(),
    accountCount: 10,
    lastAccessed: 0,
    version: 2,
    truncatedRelationshipFile: 'no-skew',
    dateZones: zones,
  });
}

describe('ready-made lists in the filter engine', () => {
  let engine: IndexedDBFilterEngine;

  beforeEach(async () => {
    vi.resetAllMocks();
    vi.mocked(hasSearchIndexes).mockResolvedValue(false);
    engine = new IndexedDBFilterEngine();
    await engine.init('h', 10);
  });

  it('should count and list the same people', async () => {
    given({
      bitsets: { notFollowingBack: [0, 1, 2, 3], following: [0, 1, 2, 3, 4] },
      dates: {
        following: [
          [0, at(2020, 1, 1)],
          [1, at(2026, 12, 20)],
          [2, at(2025, 1, 1)],
          [4, at(2019, 1, 1)],
        ],
      },
      zones: { following: 'utc' },
    });
    expect(await engine.readyMadeCounts(NOW)).toEqual({
      notBackOver3y: 1,
      notBackLast30d: 1,
      followedLast30d: 1,
      followedOver5y: 2,
    });
    expect(await engine.readyMadeToIndices('notBackOver3y', '', NOW)).toEqual([0]);
    expect(await engine.readyMadeToIndices('followedOver5y', '', NOW)).toEqual([0, 4]);
  });

  it('should sort by the date a list is built on, and by the row date without one', async () => {
    given({
      bitsets: {},
      dates: {
        following: [
          [0, at(2015, 1, 1)],
          [1, at(2018, 1, 1)],
        ],
        followers: [
          [0, at(2026, 1, 1)],
          [1, at(2019, 1, 1)],
        ],
      },
      zones: { following: 'utc', followers: 'utc' },
    });
    const order = async (by?: 'following') =>
      Array.from((await engine.sortByDate([0, 1], 'oldest', by)).indices);
    expect(await order('following')).toEqual([0, 1]);
    expect(await order()).toEqual([1, 0]);
    expect(await order('following')).toEqual([0, 1]);
  });

  it('should require every badge of a list', async () => {
    given({ bitsets: { close: [0, 1, 5], notFollowingBack: [1, 2, 5] }, dates: {}, zones: {} });
    expect(await engine.readyMadeCounts(NOW)).toEqual({ closeNotBack: 2 });
    expect(await engine.readyMadeToIndices('closeNotBack', '', NOW)).toEqual([1, 5]);
  });

  it('should leave out a list as large as its parent', async () => {
    given({
      bitsets: { pending: [0, 1] },
      dates: {
        pending: [
          [0, at(2020, 1, 1)],
          [1, at(2020, 1, 2)],
        ],
        following: [[2, at(2026, 12, 1)]],
      },
      zones: { pending: 'utc', following: 'utc' },
    });
    expect(await engine.readyMadeToIndices('pendingOver1y', '', NOW)).toEqual([0, 1]);
    expect(await engine.readyMadeCounts(NOW)).not.toHaveProperty('pendingOver1y');
  });

  it('should ignore stored date columns when the record has no dateZones', async () => {
    given({
      bitsets: { notFollowingBack: [0, 1], following: [0, 1] },
      dates: { following: [[0, at(2020, 1, 1)]] },
      zones: undefined,
    });
    expect(await engine.readyMadeCounts(NOW)).toEqual({});
    expect(await engine.readyMadeToIndices('notBackOver3y', '', NOW)).toEqual([]);
  });

  it('should not widen "over 3 years" because of one date in the future', async () => {
    given({
      bitsets: { notFollowingBack: [0, 1, 2], following: [0, 1, 2] },
      dates: {
        following: [
          [0, at(2024, 6, 1)],
          [1, at(2036, 1, 1)],
          [2, at(2020, 1, 1)],
        ],
      },
      zones: { following: 'utc' },
    });
    expect(await engine.readyMadeToIndices('notBackOver3y', '', NOW)).toEqual([2]);
  });

  it('should count years from the newest real date of an old export, not from today', async () => {
    given({
      bitsets: { notFollowingBack: [0, 1, 2, 3], following: [0, 1, 2, 3] },
      dates: {
        following: [
          [0, at(2022, 6, 1)],
          [1, at(2025, 1, 1)],
          [2, at(2036, 1, 1)],
          [3, at(2020, 1, 1)],
        ],
      },
      zones: { following: 'utc' },
    });
    expect(await engine.readyMadeToIndices('notBackOver3y', '', NOW)).toEqual([3]);
  });

  // The two tests below only bite away from UTC: run them under TZ=America/Asuncion and Asia/Jakarta.
  it.each([0, 23])('should compare local dates by the local day (read at %i:30)', async hour => {
    const local = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime() / 1000;
    const now = new Date(2026, 11, 26, hour, 30).getTime();
    given({
      bitsets: { notFollowingBack: [0, 1, 2, 3, 4], following: [0, 1, 2, 3, 4] },
      dates: {
        following: [
          [0, local(2026, 11, 26)],
          [1, local(2026, 11, 26) - 1],
          [2, local(2023, 12, 26) - 1],
          [3, local(2023, 12, 26)],
          [4, local(2026, 12, 26)],
        ],
      },
      zones: { following: 'local' },
    });
    expect(await engine.readyMadeToIndices('notBackLast30d', '', now)).toEqual([0, 4]);
    expect(await engine.readyMadeToIndices('notBackOver3y', '', now)).toEqual([2]);
  });

  it.each([0, 23])(
    'should read the newest date in the zone of its own badge (%i:30)',
    async hour => {
      given({
        bitsets: { pending: [0, 1] },
        dates: {
          pending: [
            [0, at(2024, 1, 1) - 1],
            [1, at(2024, 1, 1)],
          ],
          following: [[5, new Date(2025, 0, 1, hour, 30).getTime() / 1000]],
        },
        zones: { pending: 'utc', following: 'local' },
      });
      expect(await engine.readyMadeToIndices('pendingOver1y', '', NOW)).toEqual([0]);
    }
  );

  it('should count years from the newest date of any badge', async () => {
    given({
      bitsets: { pending: [0, 1] },
      dates: {
        pending: [
          [0, at(2022, 1, 1)],
          [1, at(2023, 9, 1)],
        ],
        followers: [[5, at(2024, 6, 1)]],
      },
      zones: { pending: 'utc', followers: 'utc' },
    });
    expect(await engine.readyMadeToIndices('pendingOver1y', '', NOW)).toEqual([0]);
  });

  it('should search inside the list', async () => {
    given({
      bitsets: { following: [0, 1, 4] },
      dates: {
        following: [
          [0, at(2019, 1, 1)],
          [1, at(2026, 12, 1)],
          [4, at(2019, 1, 1)],
        ],
      },
      zones: { following: 'utc' },
    });
    vi.mocked(hasSearchIndexes).mockResolvedValue(true);
    vi.mocked(smartSearch).mockResolvedValue(BitSet.fromIndices([1, 4]));
    expect(await engine.readyMadeToIndices('followedOver5y', 'ann', NOW)).toEqual([4]);
  });

  it('should offer nothing without a stored record', async () => {
    given({ bitsets: { close: [1], notFollowingBack: [1, 2] }, dates: {}, zones: {} });
    service.getFileMetadata.mockResolvedValue(null);
    expect(await engine.readyMadeCounts(NOW)).toEqual({});
    expect(await engine.readyMadeToIndices('closeNotBack', '', NOW)).toEqual([]);
  });

  it('should refuse to answer before init', async () => {
    const fresh = new IndexedDBFilterEngine();
    await expect(fresh.readyMadeCounts(NOW)).rejects.toThrow('Not initialized');
    await expect(fresh.readyMadeToIndices('closeNotBack', '', NOW)).rejects.toThrow(
      'Not initialized'
    );
  });
});
