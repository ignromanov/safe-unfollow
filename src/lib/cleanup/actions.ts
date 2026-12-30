import type { BadgeMap } from '@/core/types';
import type { CleanupMarkState } from './marks-db';

/** The relationship facts that decide which Instagram actions make sense for a row. */
export interface CleanupRelation {
  /** You follow them: "Unfollowed" is possible. */
  following: boolean;
  /** They follow you: "Removed follower" is possible. */
  followers: boolean;
  /** Your request is unanswered: "Request cancelled" is possible. */
  pending: boolean;
}

/** Everyone in the queue of "Not following back" is followed by you and does not follow back. */
export const QUEUE_RELATION: CleanupRelation = {
  following: true,
  followers: false,
  pending: false,
};

export function relationFromBadges(badges: BadgeMap): CleanupRelation {
  return {
    following: badges.following !== undefined,
    followers: badges.followers !== undefined,
    pending: badges.pending !== undefined,
  };
}

/** The answers that depend on the relation. Blocking is possible for anyone. */
export type InstagramAnswer = Extract<
  CleanupMarkState,
  'unfollowed' | 'removed' | 'followed' | 'cancelled'
>;

/**
 * The Instagram actions a reader could have taken on a profile, most relevant first.
 * Blocking is possible for anyone and is offered separately as a quiet action.
 */
export function instagramActionsFor(relation: CleanupRelation): readonly InstagramAnswer[] {
  const actions: InstagramAnswer[] = [];
  // Once you follow them the request was accepted, whatever the export still lists.
  const awaiting = relation.pending && !relation.following;
  if (relation.following) actions.push('unfollowed');
  if (awaiting) actions.push('cancelled');
  if (relation.followers) actions.push('removed');
  if (!relation.following && !awaiting) actions.push('followed');
  return actions;
}
