import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { AccountBadges, RelationshipSkew } from '@/core/types';
import { loadQueueCandidates } from '@/lib/cleanup/queue-candidates';
import { IndexedDBFilterEngine } from '@/lib/filtering/IndexedDBFilterEngine';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { READY_MADE_LISTS } from '@/lib/results/ready-made';

const HASH = 'queue-candidates-hash';
const DAY = 86_400;
const NOW = Date.UTC(2026, 11, 30, 12);
const ago = (days: number) => NOW / 1000 - days * DAY;

const ACCOUNTS: AccountBadges[] = [
  { username: 'new_oneway', badges: { following: ago(5), notFollowingBack: true } },
  { username: 'old_oneway', badges: { following: ago(6 * 365), notFollowingBack: true } },
  {
    username: 'close_oneway',
    badges: { following: ago(700), notFollowingBack: true, close: true },
  },
  {
    username: 'old_mutual',
    badges: { following: ago(7 * 365), followers: ago(7 * 365), mutuals: true },
  },
  { username: 'old_fan', badges: { followers: ago(4 * 365), notFollowedBack: true } },
  { username: 'new_fan', badges: { followers: ago(3), notFollowedBack: true } },
  { username: 'newest_fan', badges: { followers: ago(1), notFollowedBack: true } },
  {
    username: 'ex',
    badges: { followers: ago(900), notFollowedBack: true, unfollowed: ago(40) },
  },
  { username: 'asked', badges: { pending: ago(800) } },
];

async function seed(truncatedRelationshipFile: RelationshipSkew = 'no-skew'): Promise<void> {
  await indexedDBService.saveFileMetadata({
    fileHash: HASH,
    fileName: 'export.zip',
    fileSize: 1024,
    uploadDate: new Date(NOW),
    accountCount: ACCOUNTS.length,
    lastAccessed: NOW,
    version: 2,
    truncatedRelationshipFile,
  });
  await indexedDBService.storeAllAccounts(HASH, ACCOUNTS, {
    following: 'utc',
    followers: 'utc',
    pending: 'utc',
  });
}

const names = (ordered: readonly { index: number }[]) =>
  ordered.map(({ index }) => ACCOUNTS[index]!.username);

describe('loadQueueCandidates', () => {
  beforeEach(() => seed());
  afterEach(async () => {
    await indexedDBService.clearFile(HASH);
    indexedDBService.clearCaches();
  });

  it('holds exactly the rows of the list', async () => {
    const engine = new IndexedDBFilterEngine();
    await engine.init(HASH);
    for (const { id } of READY_MADE_LISTS) {
      const rows = await engine.readyMadeToIndices(id, '', NOW);
      expect(rows.length, id).toBeGreaterThan(0);
      const { ordered } = await loadQueueCandidates(HASH, id, NOW);
      expect(
        ordered.map(c => c.index).sort((a, b) => a - b),
        id
      ).toEqual([...rows].sort((a, b) => a - b));
    }
  });

  it('goes through a list in its own order, by its own date', async () => {
    const { ordered } = await loadQueueCandidates(HASH, 'followerLast30d', NOW);
    expect(names(ordered)).toEqual(['newest_fan', 'new_fan']);
    expect(ordered[0]!.dateSeconds).toBe(ago(1));
  });

  it('answers the parent as before', async () => {
    const { ordered, relationOf } = await loadQueueCandidates(HASH, null, NOW);
    expect(names(ordered)).toEqual(['old_oneway', 'close_oneway', 'new_oneway']);
    expect(relationOf(ordered[0]!.index)).toEqual({
      following: true,
      followers: false,
      pending: false,
    });
  });

  it('tells a mutual from a one-sided follow', async () => {
    const { ordered, relationOf } = await loadQueueCandidates(HASH, 'followedOver5y', NOW);
    expect(names(ordered)).toEqual(['old_mutual', 'old_oneway']);
    expect(ordered.map(c => relationOf(c.index))).toEqual([
      { following: true, followers: true, pending: false },
      { following: true, followers: false, pending: false },
    ]);
    const requests = await loadQueueCandidates(HASH, 'pendingOver1y', NOW);
    expect(requests.relationOf(requests.ordered[0]!.index)).toEqual({
      following: false,
      followers: false,
      pending: true,
    });
  });

  it('is empty for a list this export cannot answer', async () => {
    await seed('followers');
    indexedDBService.clearCaches();
    expect((await loadQueueCandidates(HASH, 'notBackOver3y', NOW)).ordered).toEqual([]);
  });
});
