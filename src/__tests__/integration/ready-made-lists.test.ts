import 'fake-indexeddb/auto';
import { buildAccountBadgeIndex } from '@/core/badges';
import { detectRelationshipSkew } from '@/core/parsers/relationship-skew';
import type { ParsedAll, RelationshipSkew } from '@/core/types';
import { IndexedDBFilterEngine } from '@/lib/filtering/IndexedDBFilterEngine';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { READY_MADE_LISTS, type ReadyMadeId } from '@/lib/results/ready-made';
import { beforeEach, describe, expect, it } from 'vitest';

/** Badge building, storage and the engine together, on an export read on 26 December 2026. */
const NOW = new Date(2026, 11, 26, 12).getTime();
const at = (date: string) => Date.parse(`${date}T12:00:00Z`) / 1000;
const dated = (rows: Record<string, string>) =>
  new Map(Object.entries(rows).map(([name, date]) => [name, at(date)]));

const FOLLOWING = dated({
  anna: '2018-01-10',
  boris: '2022-05-01',
  carla: '2026-12-10',
  dina: '2019-03-03',
  egor: '2026-12-05',
  ivan: '2025-02-02',
  julia: '2026-12-20',
  mark: '2017-09-09',
  nora: '2024-04-04',
});
const FOLLOWERS = dated({
  dina: '2019-04-04',
  egor: '2026-12-06',
  fima: '2020-02-02',
  gena: '2026-12-15',
  hana: '2025-06-01',
  kira: '2017-07-07',
  mark: '2026-11-30',
  nora: '2026-12-01',
});

function exportOf(following: Map<string, number>, followers: Map<string, number>): ParsedAll {
  return {
    following: new Set(following.keys()),
    followers: new Set(followers.keys()),
    followingTimestamps: following,
    followersTimestamps: followers,
    pendingSent: dated({ pavel: '2024-01-01', rita: '2026-12-01', sonya: '2025-12-25' }),
    permanentRequests: new Map(),
    restricted: new Map(),
    closeFriends: dated({ ivan: '2025-03-01', dina: '2020-01-01' }),
    unfollowed: dated({ kira: '2026-10-01', lena: '2026-10-02' }),
    dismissedSuggestions: new Map(),
  };
}

const CUT_FROM = at('2026-10-27');
const recentOnly = (rows: Map<string, number>) =>
  new Map([...rows].filter(([, seconds]) => seconds >= CUT_FROM));
const fullExport = () => exportOf(FOLLOWING, FOLLOWERS);
const cutExport = (short: 'followers' | 'following') =>
  exportOf(
    short === 'following' ? recentOnly(FOLLOWING) : FOLLOWING,
    short === 'followers' ? recentOnly(FOLLOWERS) : FOLLOWERS
  );

/** Asks for every list, not only the offered ones: a hidden list must be empty too. */
async function namesByList(parsed: ParsedAll, truncated: RelationshipSkew) {
  const hash = `ready-made-${truncated}`;
  const accounts = buildAccountBadgeIndex(parsed);
  await indexedDBService.clearFile(hash);
  await indexedDBService.saveFileMetadata({
    fileHash: hash,
    fileName: 'x.zip',
    fileSize: 1,
    uploadDate: new Date(),
    accountCount: accounts.length,
    lastAccessed: Date.now(),
    version: 2,
    truncatedRelationshipFile: truncated,
  });
  await indexedDBService.storeAllAccounts(hash, accounts, {
    following: 'utc',
    followers: 'utc',
    pending: 'utc',
    close: 'utc',
    unfollowed: 'utc',
  });

  const engine = new IndexedDBFilterEngine();
  await engine.init(hash, accounts.length);
  const names = {} as Record<ReadyMadeId, string[]>;
  for (const { id } of READY_MADE_LISTS) {
    const indices = await engine.readyMadeToIndices(id, '', NOW);
    names[id] = indices.map(i => accounts[i]!.username);
  }
  return { names, counts: await engine.readyMadeCounts(NOW) };
}

describe('ready-made lists of a stored export', () => {
  beforeEach(() => indexedDBService.clearCaches());

  it('should name the expected people in each list of a full export', async () => {
    const { names, counts } = await namesByList(fullExport(), 'no-skew');
    expect(names).toEqual({
      notBackOver3y: ['anna', 'boris'],
      closeNotBack: ['ivan'],
      notBackLast30d: ['carla', 'julia'],
      unfollowedStillFollows: ['kira'],
      followerOver3y: ['fima', 'kira'],
      followerLast30d: ['gena'],
      pendingOver1y: ['pavel'],
      followedLast30d: ['carla', 'egor', 'julia'],
      followedOver5y: ['anna', 'dina', 'mark'],
    });
    for (const { id } of READY_MADE_LISTS) expect(counts[id]).toBe(names[id].length);
  });

  it.each([
    ['followers', ['followerLast30d', 'pendingOver1y', 'followedLast30d', 'followedOver5y']],
    ['following', ['pendingOver1y', 'followedLast30d']],
  ] as const)(
    'should never name someone the full export does not (%s short)',
    async (short, kept) => {
      const full = (await namesByList(fullExport(), 'no-skew')).names;
      const cut = (await namesByList(cutExport(short), short)).names;
      for (const { id } of READY_MADE_LISTS) {
        expect(full[id]).toEqual(expect.arrayContaining(cut[id]));
      }
      // The check above must not pass on empty lists.
      for (const id of kept) expect(cut[id].length).toBeGreaterThan(0);
    }
  );

  it.each([
    ['no followers at all', new Map<string, number>()],
    ['three recent followers', new Map([...recentOnly(FOLLOWERS)].slice(0, 3))],
  ])('should not accuse anyone when the export has %s', async (_, followers) => {
    const parsed = exportOf(FOLLOWING, followers);
    const verdict = detectRelationshipSkew({
      following: parsed.followingTimestamps,
      followers: parsed.followersTimestamps,
    });
    expect(verdict).toBe('insufficient-data');

    const full = (await namesByList(fullExport(), 'no-skew')).names;
    const cut = (await namesByList(parsed, verdict)).names;
    for (const { id } of READY_MADE_LISTS) {
      expect(full[id]).toEqual(expect.arrayContaining(cut[id]));
    }
    expect(cut.followedLast30d).toEqual(full.followedLast30d);
  });
});
