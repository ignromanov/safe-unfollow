import { IndexedDBFilterEngine } from '@/lib/filtering/IndexedDBFilterEngine';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import type { ReadyMadeId } from '@/lib/results/ready-made';
import { QUEUE_RELATION, type CleanupRelation } from './actions';
import { queueListOf } from './queue-lists';
import { buildOrderedQueueCandidates, type OrderedCandidate } from './username-index';

export interface QueueCandidates {
  ordered: readonly OrderedCandidate[];
  relationOf: (index: number) => CleanupRelation;
}

/**
 * Who is in the queue of a list and in what order. `null`: the whole "Not following back".
 *
 * A ready-made list is read by the engine that draws its rows, so the two cannot disagree.
 *
 * @param now - Unix milliseconds the list's dates are counted from
 */
export async function loadQueueCandidates(
  fileHash: string,
  id: ReadyMadeId | null,
  now: number
): Promise<QueueCandidates> {
  const { dateBadge, order } = queueListOf(id);
  if (id === null) {
    const [members, dates] = await Promise.all([
      indexedDBService.getBadgeBitset(fileHash, 'notFollowingBack'),
      indexedDBService.getDateColumn(fileHash, dateBadge),
    ]);
    return {
      ordered: buildOrderedQueueCandidates(members?.toIndices() ?? [], dates, order),
      relationOf: () => QUEUE_RELATION,
    };
  }

  const readIndices = async () => {
    const engine = new IndexedDBFilterEngine();
    await engine.init(fileHash);
    return engine.readyMadeToIndices(id, '', now);
  };
  const [indices, dates, following, followers, pending] = await Promise.all([
    readIndices(),
    indexedDBService.getDateColumn(fileHash, dateBadge),
    indexedDBService.getBadgeBitset(fileHash, 'following'),
    indexedDBService.getBadgeBitset(fileHash, 'followers'),
    indexedDBService.getBadgeBitset(fileHash, 'pending'),
  ]);
  return {
    ordered: buildOrderedQueueCandidates(indices, dates, order),
    relationOf: index => ({
      following: following?.has(index) ?? false,
      followers: followers?.has(index) ?? false,
      pending: pending?.has(index) ?? false,
    }),
  };
}
