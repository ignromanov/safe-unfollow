import type { RelationshipSkew } from '@/core/types';
import { formatLocalDayKey, type CleanupMarkRecord } from './marks-db';

export const STANDARD_PACE = 40;
export const STANDARD_FREE_LIMIT = 10;
export const YOUNG_PACE = 20;
export const YOUNG_FREE_LIMIT = 5;
export const YOUNG_ACCOUNT_WINDOW_SECONDS = 180 * 86_400;

export interface DailyQuotaSnapshot {
  usedToday: number;
  freeLimit: number;
  recommendedPace: number;
  freeRemaining: number;
  proExtraCount: number;
  isPro: boolean;
  isYoungAccount: boolean;
  isFreeQuotaReached: boolean;
  isAtOrAbovePace: boolean;
}

export type UnfollowGateDecision = 'allow' | 'block_free_quota' | 'confirm_above_pace';

export function isYoungAccountFromEarliestFollow(params: {
  earliestFollowSeconds: number | null;
  truncatedRelationshipFile: RelationshipSkew;
  nowMs?: number;
}): boolean {
  const { earliestFollowSeconds, truncatedRelationshipFile, nowMs } = params;
  if (truncatedRelationshipFile === 'following') {
    return false;
  }
  if (earliestFollowSeconds === null || earliestFollowSeconds <= 0) {
    return false;
  }
  const nowSeconds = Math.floor((nowMs ?? Date.now()) / 1000);
  return nowSeconds - earliestFollowSeconds < YOUNG_ACCOUNT_WINDOW_SECONDS;
}

export function countUnfollowedToday(
  marks: ReadonlyMap<string, CleanupMarkRecord>,
  nowMs?: number,
  todayKeyOverride?: string
): number {
  const todayKey = todayKeyOverride ?? formatLocalDayKey(nowMs ?? Date.now());
  let count = 0;
  for (const record of marks.values()) {
    if (record.state === 'unfollowed' && record.dayKey === todayKey) {
      count++;
    }
  }
  return count;
}

export function computeDailyQuotaSnapshot(params: {
  marks: ReadonlyMap<string, CleanupMarkRecord>;
  isPro: boolean;
  isYoungAccount: boolean;
  nowMs?: number;
  todayKey?: string;
}): DailyQuotaSnapshot {
  const { marks, isPro, isYoungAccount, nowMs, todayKey } = params;
  const usedToday = countUnfollowedToday(marks, nowMs, todayKey);
  const freeLimit = isYoungAccount ? YOUNG_FREE_LIMIT : STANDARD_FREE_LIMIT;
  const recommendedPace = isYoungAccount ? YOUNG_PACE : STANDARD_PACE;
  const freeRemaining = Math.max(0, freeLimit - usedToday);
  const proExtraCount = recommendedPace - freeLimit;

  return {
    usedToday,
    freeLimit,
    recommendedPace,
    freeRemaining,
    proExtraCount,
    isPro,
    isYoungAccount,
    isFreeQuotaReached: !isPro && usedToday >= freeLimit,
    isAtOrAbovePace: usedToday >= recommendedPace,
  };
}

export function evaluateUnfollowAttempt(
  snapshot: DailyQuotaSnapshot,
  confirmedAbovePaceToday: boolean
): UnfollowGateDecision {
  if (!snapshot.isPro) {
    return snapshot.isFreeQuotaReached || snapshot.usedToday >= snapshot.freeLimit
      ? 'block_free_quota'
      : 'allow';
  }
  if (
    (snapshot.isAtOrAbovePace || snapshot.usedToday >= snapshot.recommendedPace) &&
    !confirmedAbovePaceToday
  ) {
    return 'confirm_above_pace';
  }
  return 'allow';
}
