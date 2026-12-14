import type { BadgeMap } from '@/core/types';
import type { CleanupMarkState } from './marks-db';

/** The two relationship facts that decide which Instagram actions make sense for a row. */
export interface CleanupRelation {
  /** You follow them: "Unfollowed" is possible. */
  following: boolean;
  /** They follow you: "Removed follower" is possible. */
  followers: boolean;
}

/** Everyone in the cleanup queue is followed by you and does not follow back. */
export const QUEUE_RELATION: CleanupRelation = { following: true, followers: false };

export function relationFromBadges(badges: BadgeMap): CleanupRelation {
  return { following: badges.following !== undefined, followers: badges.followers !== undefined };
}

/**
 * The Instagram actions a reader could have taken on a profile, most relevant first.
 * Blocking is possible for anyone and is offered separately as a quiet action.
 */
export function instagramActionsFor(
  relation: CleanupRelation
): ReadonlyArray<Extract<CleanupMarkState, 'unfollowed' | 'removed' | 'followed'>> {
  const actions: Array<'unfollowed' | 'removed' | 'followed'> = [];
  if (relation.following) actions.push('unfollowed');
  if (relation.followers) actions.push('removed');
  if (!relation.following) actions.push('followed');
  return actions;
}
