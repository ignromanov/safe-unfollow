import { describe, expect, it } from 'vitest';

import { formatLocalDayKey, type CleanupMarkRecord } from '@/lib/cleanup/marks-db';
import {
  STANDARD_FREE_LIMIT,
  STANDARD_PACE,
  YOUNG_ACCOUNT_WINDOW_SECONDS,
  YOUNG_FREE_LIMIT,
  YOUNG_PACE,
  computeDailyQuotaSnapshot,
  countUnfollowedToday,
  evaluateUnfollowAttempt,
  isYoungAccountFromEarliestFollow,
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

  describe('isYoungAccountFromEarliestFollow', () => {
    it('returns true when earliest follow is < 180 days old and following is not truncated', () => {
      const recentFollow = todayNowSeconds - 90 * 86_400;

      expect(
        isYoungAccountFromEarliestFollow({
          earliestFollowSeconds: recentFollow,
          truncatedRelationshipFile: 'no-skew',
          nowMs: todayNoon,
        })
      ).toBe(true);

      expect(
        isYoungAccountFromEarliestFollow({
          earliestFollowSeconds: recentFollow,
          truncatedRelationshipFile: 'followers',
          nowMs: todayNoon,
        })
      ).toBe(true);
    });

    it('returns false when truncatedRelationshipFile === "following" even if earliest follow is recent', () => {
      const recentFollow = todayNowSeconds - 10 * 86_400;

      expect(
        isYoungAccountFromEarliestFollow({
          earliestFollowSeconds: recentFollow,
          truncatedRelationshipFile: 'following',
          nowMs: todayNoon,
        })
      ).toBe(false);
    });

    it('returns false when earliest follow is >= 180 days old or null', () => {
      const exactBoundary = todayNowSeconds - YOUNG_ACCOUNT_WINDOW_SECONDS;
      const olderFollow = todayNowSeconds - 400 * 86_400;

      expect(
        isYoungAccountFromEarliestFollow({
          earliestFollowSeconds: exactBoundary,
          truncatedRelationshipFile: 'no-skew',
          nowMs: todayNoon,
        })
      ).toBe(false);

      expect(
        isYoungAccountFromEarliestFollow({
          earliestFollowSeconds: olderFollow,
          truncatedRelationshipFile: 'no-skew',
          nowMs: todayNoon,
        })
      ).toBe(false);

      expect(
        isYoungAccountFromEarliestFollow({
          earliestFollowSeconds: null,
          truncatedRelationshipFile: 'no-skew',
          nowMs: todayNoon,
        })
      ).toBe(false);
    });
  });

  describe('countUnfollowedToday', () => {
    it('counts only today unfollowed marks and ignores kept, gone, and previous-day unfollowed marks', () => {
      const marks = new Map<string, CleanupMarkRecord>([
        makeMark('u1', 'unfollowed', todayNoon),
        makeMark('u2', 'unfollowed', todayNoon - 60_000),
        makeMark('k1', 'kept', todayNoon),
        makeMark('g1', 'gone', todayNoon),
        makeMark('old1', 'unfollowed', yesterdayNoon),
        makeMark('old2', 'unfollowed', yesterdayNoon - 86_400_000),
      ]);

      expect(countUnfollowedToday(marks, todayNoon)).toBe(2);
    });
  });

  describe('computeDailyQuotaSnapshot and evaluateUnfollowAttempt', () => {
    it('computes 10/40 standard free snapshot (usedToday = 4 -> freeRemaining = 6, proExtraCount = 30)', () => {
      const marks = new Map<string, CleanupMarkRecord>([
        makeMark('u1', 'unfollowed', todayNoon),
        makeMark('u2', 'unfollowed', todayNoon),
        makeMark('u3', 'unfollowed', todayNoon),
        makeMark('u4', 'unfollowed', todayNoon),
        makeMark('k1', 'kept', todayNoon),
        makeMark('old', 'unfollowed', yesterdayNoon),
      ]);

      const snapshot = computeDailyQuotaSnapshot({
        marks,
        isPro: false,
        isYoungAccount: false,
        nowMs: todayNoon,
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
      expect(evaluateUnfollowAttempt(snapshot, false)).toBe('allow');
    });

    it('blocks free users once 10/10 is reached', () => {
      const marks = new Map<string, CleanupMarkRecord>(
        Array.from({ length: 10 }, (_, i) => makeMark(`u${i}`, 'unfollowed', todayNoon))
      );

      const snapshot = computeDailyQuotaSnapshot({
        marks,
        isPro: false,
        isYoungAccount: false,
        nowMs: todayNoon,
      });

      expect(snapshot.usedToday).toBe(10);
      expect(snapshot.freeRemaining).toBe(0);
      expect(snapshot.proExtraCount).toBe(30);
      expect(snapshot.isFreeQuotaReached).toBe(true);
      expect(snapshot.isAtOrAbovePace).toBe(false);
      expect(evaluateUnfollowAttempt(snapshot, false)).toBe('block_free_quota');
      expect(evaluateUnfollowAttempt(snapshot, true)).toBe('block_free_quota');
    });

    it('uses 5/20 limits for young accounts', () => {
      const marksUnder = new Map<string, CleanupMarkRecord>(
        Array.from({ length: 3 }, (_, i) => makeMark(`u${i}`, 'unfollowed', todayNoon))
      );
      const under = computeDailyQuotaSnapshot({
        marks: marksUnder,
        isPro: false,
        isYoungAccount: true,
        nowMs: todayNoon,
      });
      expect(under.freeLimit).toBe(5);
      expect(under.recommendedPace).toBe(20);
      expect(under.freeRemaining).toBe(2);
      expect(under.proExtraCount).toBe(15);
      expect(evaluateUnfollowAttempt(under, false)).toBe('allow');

      const marksReached = new Map<string, CleanupMarkRecord>(
        Array.from({ length: 5 }, (_, i) => makeMark(`u${i}`, 'unfollowed', todayNoon))
      );
      const reached = computeDailyQuotaSnapshot({
        marks: marksReached,
        isPro: false,
        isYoungAccount: true,
        nowMs: todayNoon,
      });
      expect(reached.isFreeQuotaReached).toBe(true);
      expect(evaluateUnfollowAttempt(reached, false)).toBe('block_free_quota');
    });

    it('allows Pro users past 10 without free-quota block and asks once at recommended pace (40 / 20)', () => {
      const below40Marks = new Map<string, CleanupMarkRecord>(
        Array.from({ length: 25 }, (_, i) => makeMark(`u${i}`, 'unfollowed', todayNoon))
      );
      const below40 = computeDailyQuotaSnapshot({
        marks: below40Marks,
        isPro: true,
        isYoungAccount: false,
        nowMs: todayNoon,
      });
      expect(below40.isFreeQuotaReached).toBe(false);
      expect(below40.isAtOrAbovePace).toBe(false);
      expect(evaluateUnfollowAttempt(below40, false)).toBe('allow');

      const at40Marks = new Map<string, CleanupMarkRecord>(
        Array.from({ length: 40 }, (_, i) => makeMark(`u${i}`, 'unfollowed', todayNoon))
      );
      const at40 = computeDailyQuotaSnapshot({
        marks: at40Marks,
        isPro: true,
        isYoungAccount: false,
        nowMs: todayNoon,
      });
      expect(at40.isFreeQuotaReached).toBe(false);
      expect(at40.isAtOrAbovePace).toBe(true);
      expect(evaluateUnfollowAttempt(at40, false)).toBe('confirm_above_pace');
      expect(evaluateUnfollowAttempt(at40, true)).toBe('allow');

      const youngProAt20Marks = new Map<string, CleanupMarkRecord>(
        Array.from({ length: 20 }, (_, i) => makeMark(`u${i}`, 'unfollowed', todayNoon))
      );
      const youngProAt20 = computeDailyQuotaSnapshot({
        marks: youngProAt20Marks,
        isPro: true,
        isYoungAccount: true,
        nowMs: todayNoon,
      });
      expect(youngProAt20.isAtOrAbovePace).toBe(true);
      expect(evaluateUnfollowAttempt(youngProAt20, false)).toBe('confirm_above_pace');
      expect(evaluateUnfollowAttempt(youngProAt20, true)).toBe('allow');
    });
  });
});
