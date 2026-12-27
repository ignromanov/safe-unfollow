import { namesTruncatedFile } from '@/core/types';
import type { BadgeKey, DateZone, DateZones, RelationshipSkew } from '@/core/types';
import {
  earlierDay,
  minusDays,
  minusYears,
  startOfDay,
  type CalendarDay,
} from '@/lib/calendar-day';
import type { RowDateBadge } from '@/lib/follow-dates';

export type ReadyMadeId =
  | 'notBackOver3y'
  | 'closeNotBack'
  | 'notBackLast30d'
  | 'unfollowedStillFollows'
  | 'followerOver3y'
  | 'followerLast30d'
  | 'pendingOver1y'
  | 'followedLast30d'
  | 'followedOver5y';

export type ReadyMadeDateRule =
  /** Older than this many years, counted from the newest date in the export. */
  | { badge: RowDateBadge; overYears: number }
  /** Within this many days, counted from today. */
  | { badge: RowDateBadge; lastDays: number };

export interface ReadyMadeList {
  id: ReadyMadeId;
  /** The list this one is a part of. */
  parent: BadgeKey;
  /** An account must have every one of them. */
  badges: readonly BadgeKey[];
  date: ReadyMadeDateRule | null;
  /** Whether the list still names only the right people when that file arrived short. */
  survives: { followers: boolean; following: boolean };
}

/** A missing id means the list is not offered: unavailable, empty, or the same as its parent. */
export type ReadyMadeCounts = Partial<Record<ReadyMadeId, number>>;

const NEITHER = { followers: false, following: false };
const EITHER = { followers: true, following: true };
const SHORT_FOLLOWERS_ONLY = { followers: true, following: false };

/** Every condition of every list, in the order the lists are offered. Nothing is decided elsewhere. */
export const READY_MADE_LISTS: readonly ReadyMadeList[] = [
  {
    id: 'notBackOver3y',
    parent: 'notFollowingBack',
    badges: ['notFollowingBack'],
    date: { badge: 'following', overYears: 3 },
    survives: NEITHER,
  },
  {
    id: 'closeNotBack',
    parent: 'notFollowingBack',
    badges: ['close', 'notFollowingBack'],
    date: null,
    survives: NEITHER,
  },
  {
    id: 'notBackLast30d',
    parent: 'notFollowingBack',
    badges: ['notFollowingBack'],
    date: { badge: 'following', lastDays: 30 },
    survives: NEITHER,
  },
  {
    id: 'unfollowedStillFollows',
    parent: 'unfollowed',
    badges: ['unfollowed', 'notFollowedBack'],
    date: null,
    survives: NEITHER,
  },
  {
    id: 'followerOver3y',
    parent: 'notFollowedBack',
    badges: ['notFollowedBack'],
    date: { badge: 'followers', overYears: 3 },
    survives: NEITHER,
  },
  {
    id: 'followerLast30d',
    parent: 'notFollowedBack',
    badges: ['notFollowedBack'],
    date: { badge: 'followers', lastDays: 30 },
    survives: SHORT_FOLLOWERS_ONLY,
  },
  {
    id: 'pendingOver1y',
    parent: 'pending',
    badges: ['pending'],
    date: { badge: 'pending', overYears: 1 },
    survives: EITHER,
  },
  {
    id: 'followedLast30d',
    parent: 'following',
    badges: ['following'],
    date: { badge: 'following', lastDays: 30 },
    survives: EITHER,
  },
  {
    id: 'followedOver5y',
    parent: 'following',
    badges: ['following'],
    date: { badge: 'following', overYears: 5 },
    survives: SHORT_FOLLOWERS_ONLY,
  },
];

/** `standalone`: the button stands where its parent is not named, so it has to say more itself. */
export interface OfferedReadyMade {
  id: ReadyMadeId;
  standalone: boolean;
}

/**
 * The buttons under an open list, before anyone asks how many accounts each one holds.
 *
 * A short followers file hides every part of "Not following back", so the parts of "Following"
 * stand there. They keep one label in both places: a press must not change the button.
 */
export function offeredUnder(
  openList: BadgeKey | 'all' | null,
  truncated: RelationshipSkew
): OfferedReadyMade[] {
  const followersShort = truncated === 'followers';
  const parent = followersShort && openList === 'notFollowingBack' ? 'following' : openList;
  return READY_MADE_LISTS.filter(list => list.parent === parent).map(({ id }) => ({
    id,
    standalone: followersShort && parent === 'following',
  }));
}

export function readyMadeList(id: ReadyMadeId): ReadyMadeList {
  const list = READY_MADE_LISTS.find(l => l.id === id);
  if (!list) throw new Error(`Unknown ready-made list: ${id}`);
  return list;
}

/**
 * Whether this export can answer the list at all. `zones: null` is a record without dates.
 *
 * `insufficient-data` is an export too small or too cut to judge, so either file may be short:
 * a missing followers file ends up here, and every mutual would read as "not following back".
 */
export function isAvailable(
  list: ReadyMadeList,
  zones: DateZones | null,
  truncated: RelationshipSkew
): boolean {
  if (namesTruncatedFile(truncated) && !list.survives[truncated]) return false;
  if (truncated === 'insufficient-data' && !(list.survives.followers && list.survives.following)) {
    return false;
  }
  return list.date === null || zones?.[list.date.badge] !== undefined;
}

/** The rule as Unix seconds: a date is in when `from <= seconds < until`. */
export function dateWindow(
  rule: ReadyMadeDateRule,
  zone: DateZone,
  { today, newest }: { today: CalendarDay; newest: CalendarDay }
): { from: number; until: number } {
  if ('lastDays' in rule) {
    return {
      from: startOfDay(minusDays(today, rule.lastDays), zone),
      until: startOfDay(minusDays(today, -1), zone),
    };
  }
  // One wrong date in the future must not make everyone else look older.
  const reference = earlierDay(newest, today);
  return { from: 0, until: startOfDay(minusYears(reference, rule.overYears), zone) };
}
