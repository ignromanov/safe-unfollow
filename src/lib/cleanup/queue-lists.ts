import type { BadgeKey, RelationshipSkew } from '@/core/types';
import type { RowDateBadge } from '@/lib/follow-dates';
import type { ReadyMadeId } from '@/lib/results/ready-made';
import { instagramActionsFor, type CleanupRelation, type InstagramAnswer } from './actions';

export type IntroKey =
  'followNewest' | 'followerOldest' | 'followerNewest' | 'requestOldest' | 'plain';

/** How the cleanup queue goes through one list. Who is in it is decided by `READY_MADE_LISTS`. */
export interface QueueList {
  /** The first answer on the card. */
  answer: InstagramAnswer;
  dateBadge: RowDateBadge;
  /** `index`: the order of the export, for lists that are not about a date. */
  order: 'oldest' | 'newest' | 'index';
  /** `null`: the intro of the whole "Not following back". */
  intro: IntroKey | null;
  /** `cleanup`: "Start cleanup", the main button. `oneByOne`: "Start one by one", the second. */
  start: 'cleanup' | 'oneByOne';
}

const WHOLE_LIST: QueueList = {
  answer: 'unfollowed',
  dateBadge: 'following',
  order: 'oldest',
  intro: null,
  start: 'cleanup',
};

const NEWEST_FOLLOWS: QueueList = {
  answer: 'unfollowed',
  dateBadge: 'following',
  order: 'newest',
  intro: 'followNewest',
  start: 'oneByOne',
};

const QUEUE_LISTS: Record<ReadyMadeId, QueueList> = {
  notBackOver3y: WHOLE_LIST,
  closeNotBack: {
    answer: 'unfollowed',
    dateBadge: 'following',
    order: 'index',
    intro: 'plain',
    start: 'oneByOne',
  },
  notBackLast30d: NEWEST_FOLLOWS,
  followedLast30d: NEWEST_FOLLOWS,
  followedOver5y: { ...WHOLE_LIST, start: 'oneByOne' },
  unfollowedStillFollows: {
    answer: 'removed',
    dateBadge: 'followers',
    order: 'index',
    intro: 'plain',
    start: 'oneByOne',
  },
  followerOver3y: {
    answer: 'removed',
    dateBadge: 'followers',
    order: 'oldest',
    intro: 'followerOldest',
    start: 'oneByOne',
  },
  followerLast30d: {
    answer: 'followed',
    dateBadge: 'followers',
    order: 'newest',
    intro: 'followerNewest',
    start: 'oneByOne',
  },
  pendingOver1y: {
    answer: 'cancelled',
    dateBadge: 'pending',
    order: 'oldest',
    intro: 'requestOldest',
    start: 'cleanup',
  },
};

/** `null`: the whole "Not following back". */
export function queueListOf(id: ReadyMadeId | null): QueueList {
  return id === null ? WHOLE_LIST : QUEUE_LISTS[id];
}

/**
 * The first answer for this person: the list's own when it is possible with them. An export can list
 * a request to somebody you already follow, and a new follower can have your request waiting.
 */
export function queueAnswerOf(id: ReadyMadeId | null, relation: CleanupRelation): InstagramAnswer {
  const { answer } = queueListOf(id);
  const possible = instagramActionsFor(relation);
  return possible.includes(answer) ? answer : (possible[0] ?? answer);
}

/** What the card says about the person, from their own relation: some lists also hold mutuals. */
export function queueBadgeOf(
  id: ReadyMadeId | null,
  relation: CleanupRelation,
  truncated: RelationshipSkew
): BadgeKey {
  if (id === null) return 'notFollowingBack';
  if (!relation.following) return relation.pending ? 'pending' : 'notFollowedBack';
  if (relation.followers) return 'mutuals';
  // A short followers file leaves mutuals out, so "not following back" would be a guess.
  const followersUnsure = truncated === 'followers' || truncated === 'insufficient-data';
  return followersUnsure ? 'following' : 'notFollowingBack';
}
