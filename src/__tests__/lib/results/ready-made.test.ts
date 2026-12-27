import type { DateZones, RelationshipSkew } from '@/core/types';
import {
  READY_MADE_LISTS,
  dateWindow,
  isAvailable,
  offeredUnder,
  readyMadeList,
  type ReadyMadeDateRule,
} from '@/lib/results/ready-made';
import { describe, expect, it } from 'vitest';

const ALL: DateZones = { following: 'utc', followers: 'utc', pending: 'utc' };
const available = (zones: DateZones | null, truncated: RelationshipSkew) =>
  READY_MADE_LISTS.filter(l => isAvailable(l, zones, truncated)).map(l => l.id);

describe('which buttons stand under an open list', () => {
  const ids = (...args: Parameters<typeof offeredUnder>) => offeredUnder(...args).map(o => o.id);

  it('should offer the parts of that list, in the order of the table', () => {
    expect(ids('notFollowingBack', 'no-skew')).toEqual([
      'notBackOver3y',
      'closeNotBack',
      'notBackLast30d',
    ]);
    expect(ids('following', 'no-skew')).toEqual(['followedLast30d', 'followedOver5y']);
  });

  it('should offer none under a list without parts, or under combined filters', () => {
    expect(ids('mutuals', 'no-skew')).toEqual([]);
    expect(ids('all', 'no-skew')).toEqual([]);
    expect(ids(null, 'no-skew')).toEqual([]);
  });

  it('should put the parts of "Following" under "Not following back" when followers are short', () => {
    expect(ids('notFollowingBack', 'followers')).toEqual(['followedLast30d', 'followedOver5y']);
    expect(ids('notFollowingBack', 'following')).not.toContain('followedLast30d');
  });

  it('should let them name themselves in both places, so a press changes no label', () => {
    for (const list of ['notFollowingBack', 'following'] as const) {
      expect(offeredUnder(list, 'followers').every(o => o.standalone)).toBe(true);
    }
    expect(offeredUnder('following', 'no-skew').some(o => o.standalone)).toBe(false);
    expect(offeredUnder('pending', 'followers').some(o => o.standalone)).toBe(false);
  });
});

describe('which lists an export can offer', () => {
  it.each(['no-skew', 'not-applicable'] as const)(
    'should offer all nine when no file is named short (%s)',
    verdict => {
      expect(available(ALL, verdict)).toHaveLength(9);
    }
  );

  it('should keep C, G, H and I when followers are short', () => {
    expect(available(ALL, 'followers')).toEqual([
      'followerLast30d',
      'pendingOver1y',
      'followedLast30d',
      'followedOver5y',
    ]);
  });

  it('should keep C and H when following is short', () => {
    expect(available(ALL, 'following')).toEqual(['pendingOver1y', 'followedLast30d']);
  });

  it.each([null, {}])('should keep F and D without dates (%j)', zones => {
    expect(available(zones, 'no-skew')).toEqual(['closeNotBack', 'unfollowedStillFollows']);
  });

  it('should hide only the lists whose own date is missing', () => {
    const ids = available({ following: 'utc', pending: 'utc' }, 'no-skew');
    expect(ids).toHaveLength(7);
    expect(ids).not.toContain('followerOver3y');
    expect(ids).not.toContain('followerLast30d');
  });

  it('should keep only C and H when nobody could tell whether a file is short', () => {
    expect(available(ALL, 'insufficient-data')).toEqual(['pendingOver1y', 'followedLast30d']);
  });

  it('should find a list by its id', () => {
    expect(readyMadeList('followedOver5y')).toMatchObject({
      parent: 'following',
      date: { badge: 'following', overYears: 5 },
    });
  });
});

describe('the dates a list takes', () => {
  const day = (year: number, month: number, d: number) => ({ year, month, day: d });
  const at = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 1000;
  const TODAY = day(2026, 12, 26);
  const inside = (rule: ReadyMadeDateRule, seconds: number, newest = TODAY) => {
    const { from, until } = dateWindow(rule, 'utc', { today: TODAY, newest });
    return from <= seconds && seconds < until;
  };
  const LAST_30 = { badge: 'following', lastDays: 30 } as const;
  const OVER_3 = { badge: 'following', overYears: 3 } as const;

  it('should include day 30 and today, not day 31 or tomorrow', () => {
    expect(inside(LAST_30, at(2026, 11, 26))).toBe(true);
    expect(inside(LAST_30, at(2026, 11, 26) - 1)).toBe(false);
    expect(inside(LAST_30, at(2026, 12, 27) - 1)).toBe(true);
    expect(inside(LAST_30, at(2026, 12, 27))).toBe(false);
  });

  it('should count "over 3 years" from the day before the anniversary', () => {
    expect(inside(OVER_3, at(2023, 12, 26) - 1)).toBe(true);
    expect(inside(OVER_3, at(2023, 12, 26))).toBe(false);
  });

  it('should count years from the newest date of an old export', () => {
    expect(inside(OVER_3, at(2022, 6, 1), day(2025, 1, 1))).toBe(false);
    expect(inside(OVER_3, at(2021, 12, 31), day(2025, 1, 1))).toBe(true);
  });

  it('should never count years from a date in the future', () => {
    expect(inside(OVER_3, at(2024, 6, 1), day(2036, 1, 1))).toBe(false);
  });
});
