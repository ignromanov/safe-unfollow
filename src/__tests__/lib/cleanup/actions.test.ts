import { describe, expect, it } from 'vitest';

import { instagramActionsFor, relationFromBadges } from '@/lib/cleanup/actions';

describe('instagramActionsFor', () => {
  it('offers cancelling and no follow for a pending request', () => {
    expect(instagramActionsFor({ following: false, followers: false, pending: true })).toEqual([
      'cancelled',
    ]);
    expect(instagramActionsFor({ following: false, followers: true, pending: true })).toEqual([
      'cancelled',
      'removed',
    ]);
  });

  it('ignores a stale request once you follow them', () => {
    expect(instagramActionsFor({ following: true, followers: false, pending: true })).toEqual([
      'unfollowed',
    ]);
  });

  it('answers the other relations as before', () => {
    expect(instagramActionsFor({ following: true, followers: true, pending: false })).toEqual([
      'unfollowed',
      'removed',
    ]);
    expect(instagramActionsFor({ following: false, followers: true, pending: false })).toEqual([
      'removed',
      'followed',
    ]);
  });
});

describe('relationFromBadges', () => {
  it('reads the unanswered request from the badges', () => {
    expect(relationFromBadges({ pending: 1_700_000_000 })).toEqual({
      following: false,
      followers: false,
      pending: true,
    });
    expect(relationFromBadges({ following: true }).pending).toBe(false);
  });
});
