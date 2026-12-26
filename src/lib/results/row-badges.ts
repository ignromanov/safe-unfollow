import type { ListId } from '@/components/results/list-visuals';
import { BADGE_ORDER } from '@/core/badges';
import type { BadgeKey, BadgeMap } from '@/core/types';

/** By priority: an account's relation is the first of these it has. */
const ROW_RELATIONS = [
  'pending',
  'mutuals',
  'notFollowingBack',
  'notFollowedBack',
] as const satisfies readonly BadgeKey[];

export type RowRelation = (typeof ROW_RELATIONS)[number];

/** Badges that everyone in a list has by its definition, besides the list's own. */
const IMPLIED_BADGES: Partial<Record<ListId, readonly BadgeKey[]>> = {
  notFollowingBack: ['following'],
  notFollowedBack: ['followers'],
  mutuals: ['following', 'followers'],
};

/** Whether the open list already says this about every row. */
function saidByList(
  openList: ListId | null | undefined,
  listBadges: readonly BadgeKey[],
  badge: BadgeKey
): boolean {
  if (listBadges.includes(badge)) return true;
  if (!openList) return false;
  return badge === openList || (IMPLIED_BADGES[openList]?.includes(badge) ?? false);
}

/** What a row says besides its date: one relation, drawn as an icon, and the rarer badges as words. */
export function rowBadges(
  badges: BadgeMap,
  openList: ListId | null | undefined,
  /** Badges a ready-made list asks of everyone in it. */
  listBadges: readonly BadgeKey[] = []
): { relation: RowRelation | null; labels: BadgeKey[] } {
  const relation = ROW_RELATIONS.find(key => badges[key]);
  // These three relations already say who follows whom.
  const directed = Boolean(badges.mutuals || badges.notFollowingBack || badges.notFollowedBack);

  const labels = BADGE_ORDER.filter(
    key =>
      badges[key] &&
      key !== relation &&
      !saidByList(openList, listBadges, key) &&
      !(directed && (key === 'following' || key === 'followers'))
  );

  return {
    relation: relation && !saidByList(openList, listBadges, relation) ? relation : null,
    labels,
  };
}
