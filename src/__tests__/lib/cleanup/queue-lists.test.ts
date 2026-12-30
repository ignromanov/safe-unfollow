import { describe, expect, it } from 'vitest';

import type { CleanupRelation } from '@/lib/cleanup/actions';
import { queueBadgeOf, queueListOf } from '@/lib/cleanup/queue-lists';
import { READY_MADE_LISTS } from '@/lib/results/ready-made';

const ONE_SIDED: CleanupRelation = { following: true, followers: false, pending: false };
const MUTUAL: CleanupRelation = { following: true, followers: true, pending: false };
const FOLLOWER: CleanupRelation = { following: false, followers: true, pending: false };
const REQUESTED: CleanupRelation = { following: false, followers: false, pending: true };

const row = (
  answer: string,
  dateBadge: string,
  order: string,
  intro: string | null,
  start: string
) => ({ answer, dateBadge, order, intro, start });

const EXPECTED = {
  notBackOver3y: row('unfollowed', 'following', 'oldest', null, 'cleanup'),
  closeNotBack: row('unfollowed', 'following', 'index', 'plain', 'oneByOne'),
  notBackLast30d: row('unfollowed', 'following', 'newest', 'followNewest', 'oneByOne'),
  followedLast30d: row('unfollowed', 'following', 'newest', 'followNewest', 'oneByOne'),
  followedOver5y: row('unfollowed', 'following', 'oldest', null, 'oneByOne'),
  unfollowedStillFollows: row('removed', 'followers', 'index', 'plain', 'oneByOne'),
  followerOver3y: row('removed', 'followers', 'oldest', 'followerOldest', 'oneByOne'),
  followerLast30d: row('followed', 'followers', 'newest', 'followerNewest', 'oneByOne'),
  pendingOver1y: row('cancelled', 'pending', 'oldest', 'requestOldest', 'cleanup'),
};

describe('queueListOf', () => {
  it('has a queue for every ready-made list', () => {
    expect(READY_MADE_LISTS.map(list => list.id).sort()).toEqual(Object.keys(EXPECTED).sort());
    for (const list of READY_MADE_LISTS) {
      expect(queueListOf(list.id), list.id).toEqual(EXPECTED[list.id]);
      if (list.date) expect(queueListOf(list.id).dateBadge, list.id).toBe(list.date.badge);
    }
  });

  it('keeps the queue of the whole list as shipped', () => {
    expect(queueListOf(null)).toEqual(row('unfollowed', 'following', 'oldest', null, 'cleanup'));
  });
});

describe('queueBadgeOf', () => {
  it('does not call a mutual one-sided when the followers file is short', () => {
    expect(queueBadgeOf('followedOver5y', ONE_SIDED, 'followers')).toBe('following');
    expect(queueBadgeOf('followedOver5y', ONE_SIDED, 'insufficient-data')).toBe('following');
    expect(queueBadgeOf('followedOver5y', ONE_SIDED, 'no-skew')).toBe('notFollowingBack');
  });

  it('names the relation', () => {
    expect(queueBadgeOf('followedLast30d', MUTUAL, 'no-skew')).toBe('mutuals');
    expect(queueBadgeOf('followerOver3y', FOLLOWER, 'no-skew')).toBe('notFollowedBack');
    expect(queueBadgeOf('pendingOver1y', REQUESTED, 'no-skew')).toBe('pending');
  });

  it('names everyone in the whole list as not following back', () => {
    for (const relation of [ONE_SIDED, MUTUAL, FOLLOWER, REQUESTED]) {
      expect(queueBadgeOf(null, relation, 'followers')).toBe('notFollowingBack');
    }
  });
});
