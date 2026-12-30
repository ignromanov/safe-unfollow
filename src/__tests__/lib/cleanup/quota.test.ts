import { describe, expect, it } from 'vitest';

import { formatLocalDayKey, type CleanupMarkRecord } from '@/lib/cleanup/marks-db';
import {
  STANDARD_FREE_LIMIT,
  STANDARD_PACE,
  YOUNG_ACCOUNT_WINDOW_SECONDS,
  YOUNG_FREE_LIMIT,
  YOUNG_PACE,
  computeDailyQuotaSnapshot,
  countActionsToday,
  accountAge,
  isQuotaAction,
} from '@/lib/cleanup/quota';

function makeMark(
  username: string,
  state: CleanupMarkRecord['state'],
  epochMs: number
): [string, CleanupMarkRecord] {
  return [
    username,
    {
      username,
      state,
      updatedAt: epochMs,
      dayKey: formatLocalDayKey(epochMs),
    },
  ];
}

describe('quota', () => {
  const todayNoon = new Date(2026, 6, 15, 12, 0, 0).getTime();
  const yesterdayNoon = new Date(2026, 6, 14, 12, 0, 0).getTime();
  const todayNowSeconds = Math.floor(todayNoon / 1000);

  it('exports the expected quota constants', () => {
    expect(STANDARD_PACE).toBe(40);
    expect(STANDARD_FREE_LIMIT).toBe(10);
    expect(YOUNG_PACE).toBe(20);
    expect(YOUNG_FREE_LIMIT).toBe(5);
    expect(YOUNG_ACCOUNT_WINDOW_SECONDS).toBe(180 * 86_400);
  });

  it('spends the daily limit on a cancelled request', () => {
    const marks = new Map(
      Array.from({ length: 10 }, (_, i) => makeMark(`asked_${i}`, 'cancelled', todayNoon))
    );
    const snapshot = computeDailyQuotaSnapshot({
      marks,
      isPro: false,
      isYoungAccount: false,
      todayKey: formatLocalDayKey(todayNoon),
    });
    expect(snapshot.isFreeQuotaReached).toBe(true);
  });

  describe('accountAge young/established', () => {
    it('returns true when earliest follow is < 180 days old and following is not truncated', () => {
      const recentFollow = todayNowSeconds - 90 * 86_400;

      expect(
        accountAge({
          earliestFollowSeconds: recentFollow,
          truncatedRelationshipFile: 'no-skew',
          nowMs: todayNoon,
        })
      ).toBe('young');

      expect(
        accountAge({
          earliestFollowSeconds: recentFollow,
          truncatedRelationshipFile: 'followers',
          nowMs: todayNoon,
        })
      ).toBe('young');
    });

    it('returns false when truncatedRelationshipFile === "following" even if earliest follow is recent', () => {
      const recentFollow = todayNowSeconds - 10 * 86_400;

      expect(
        accountAge({
          earliestFollowSeconds: recentFollow,
          truncatedRelationshipFile: 'following',
          nowMs: todayNoon,
        })
      ).toBe('unknown');
    });

    it('returns false when earliest follow is >= 180 days old or null', () => {
      const exactBoundary = todayNowSeconds - YOUNG_ACCOUNT_WINDOW_SECONDS;
      const olderFollow = todayNowSeconds - 400 * 86_400;

      expect(
        accountAge({
          earliestFollowSeconds: exactBoundary,
          truncatedRelationshipFile: 'no-skew',
          nowMs: todayNoon,
        })
      ).toBe('established');

      expect(
        accountAge({
          earliestFollowSeconds: olderFollow,
          truncatedRelationshipFile: 'no-skew',
          nowMs: todayNoon,
        })
      ).toBe('established');

      expect(
        accountAge({
          earliestFollowSeconds: null,
          truncatedRelationshipFile: 'no-skew',
          nowMs: todayNoon,
        })
      ).toBe('unknown');
    });
  });

  describe('countActionsToday', () => {
    it("counts today's Instagram actions (unfollowed, removed, followed, blocked) and ignores kept, gone and earlier days", () => {
      const marks = new Map<string, CleanupMarkRecord>([
        makeMark('u1', 'unfollowed', todayNoon),
        makeMark('u2', 'unfollowed', todayNoon - 60_000),
        makeMark('k1', 'kept', todayNoon),
        makeMark('r1', 'removed', todayNoon),
        makeMark('f1', 'followed', todayNoon),
        makeMark('b1', 'blocked', todayNoon),
        makeMark('g1', 'gone', todayNoon),
        makeMark('old1', 'unfollowed', yesterdayNoon),
        makeMark('old2', 'unfollowed', yesterdayNoon - 86_400_000),
      ]);

      expect(countActionsToday(marks, formatLocalDayKey(todayNoon))).toBe(5);
    });

    it('names the four Instagram actions as the ones that spend the limit', () => {
      expect(['unfollowed', 'removed', 'followed', 'blocked'].every(isQuotaAction)).toBe(true);
      expect(['kept', 'gone', 'later'].some(isQuotaAction)).toBe(false);
    });
  });

  describe('computeDailyQuotaSnapshot', () => {
    it('computes 10/40 standard free snapshot (usedToday = 4 -> freeRemaining = 6, proExtraCount = 30)', () => {
      const marks = new Map<string, CleanupMarkRecord>([
        // Four Instagram actions of three kinds; Keep and yesterday's unfollow do not count.
        makeMark('u1', 'unfollowed', todayNoon),
        makeMark('u2', 'unfollowed', todayNoon),
        makeMark('r1', 'removed', todayNoon),
        makeMark('f1', 'followed', todayNoon),
        makeMark('k1', 'kept', todayNoon),
        makeMark('old', 'unfollowed', yesterdayNoon),
      ]);

      const snapshot = computeDailyQuotaSnapshot({
        marks,
        isPro: false,
        isYoungAccount: false,
        todayKey: formatLocalDayKey(todayNoon),
      });

      expect(snapshot).toEqual({
        usedToday: 4,
        freeLimit: 10,
        recommendedPace: 40,
        freeRemaining: 6,
        proExtraCount: 30,
        isPro: false,
        isYoungAccount: false,
        isFreeQuotaReached: false,
        isAtOrAbovePace: false,
      });
    });

    it('marks the free quota reached at 10/10', () => {
      const marks = new Map<string, CleanupMarkRecord>(
        Array.from({ length: 10 }, (_, i) => makeMark(`u${i}`, 'unfollowed', todayNoon))
      );

      const snapshot = computeDailyQuotaSnapshot({
        marks,
        isPro: false,
        isYoungAccount: false,
        todayKey: formatLocalDayKey(todayNoon),
      });

      expect(snapshot.usedToday).toBe(10);
      expect(snapshot.freeRemaining).toBe(0);
      expect(snapshot.proExtraCount).toBe(30);
      expect(snapshot.isFreeQuotaReached).toBe(true);
      expect(snapshot.isAtOrAbovePace).toBe(false);
    });

    it('uses 5/20 limits for young accounts', () => {
      const marksUnder = new Map<string, CleanupMarkRecord>(
        Array.from({ length: 3 }, (_, i) => makeMark(`u${i}`, 'unfollowed', todayNoon))
      );
      const under = computeDailyQuotaSnapshot({
        marks: marksUnder,
        isPro: false,
        isYoungAccount: true,
        todayKey: formatLocalDayKey(todayNoon),
      });
      expect(under.freeLimit).toBe(5);
      expect(under.recommendedPace).toBe(20);
      expect(under.freeRemaining).toBe(2);
      expect(under.proExtraCount).toBe(15);

      const marksReached = new Map<string, CleanupMarkRecord>(
        Array.from({ length: 5 }, (_, i) => makeMark(`u${i}`, 'unfollowed', todayNoon))
      );
      const reached = computeDailyQuotaSnapshot({
        marks: marksReached,
        isPro: false,
        isYoungAccount: true,
        todayKey: formatLocalDayKey(todayNoon),
      });
      expect(reached.isFreeQuotaReached).toBe(true);
    });

    it('never reaches the free quota for Pro and flags the recommended pace (40 / 20)', () => {
      const below40Marks = new Map<string, CleanupMarkRecord>(
        Array.from({ length: 25 }, (_, i) => makeMark(`u${i}`, 'unfollowed', todayNoon))
      );
      const below40 = computeDailyQuotaSnapshot({
        marks: below40Marks,
        isPro: true,
        isYoungAccount: false,
        todayKey: formatLocalDayKey(todayNoon),
      });
      expect(below40.isFreeQuotaReached).toBe(false);
      expect(below40.isAtOrAbovePace).toBe(false);

      const at40Marks = new Map<string, CleanupMarkRecord>(
        Array.from({ length: 40 }, (_, i) => makeMark(`u${i}`, 'unfollowed', todayNoon))
      );
      const at40 = computeDailyQuotaSnapshot({
        marks: at40Marks,
        isPro: true,
        isYoungAccount: false,
        todayKey: formatLocalDayKey(todayNoon),
      });
      expect(at40.isFreeQuotaReached).toBe(false);
      expect(at40.isAtOrAbovePace).toBe(true);

      const youngProAt20Marks = new Map<string, CleanupMarkRecord>(
        Array.from({ length: 20 }, (_, i) => makeMark(`u${i}`, 'unfollowed', todayNoon))
      );
      const youngProAt20 = computeDailyQuotaSnapshot({
        marks: youngProAt20Marks,
        isPro: true,
        isYoungAccount: true,
        todayKey: formatLocalDayKey(todayNoon),
      });
      expect(youngProAt20.isAtOrAbovePace).toBe(true);
    });
  });
});

describe('accountAge unknown', () => {
  it('is known when the following file is whole and carries a follow date', () => {
    expect(
      accountAge({
        earliestFollowSeconds: 1_700_000_000,
        truncatedRelationshipFile: 'no-skew',
      })
    ).not.toBe('unknown');
  });

  it('is unknown without a follow date', () => {
    expect(accountAge({ earliestFollowSeconds: null, truncatedRelationshipFile: 'no-skew' })).toBe(
      'unknown'
    );
    expect(accountAge({ earliestFollowSeconds: 0, truncatedRelationshipFile: 'no-skew' })).toBe(
      'unknown'
    );
  });

  it('is unknown when a date range cut the following file', () => {
    expect(
      accountAge({
        earliestFollowSeconds: 1_700_000_000,
        truncatedRelationshipFile: 'following',
      })
    ).toBe('unknown');
  });
});
