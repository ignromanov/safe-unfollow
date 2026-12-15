import type { RelationshipSkew } from '@/core/types';
import { formatLocalDayKey, type CleanupMarkRecord, type CleanupMarkState } from './marks-db';

/**
 * Marks for actions the reader took in Instagram. Instagram rate-limits all four, so all four
 * spend the daily pace; Keep and Account gone are decisions about a row and spend nothing.
 */
export const QUOTA_ACTIONS: readonly CleanupMarkState[] = [
  'unfollowed',
  'removed',
  'followed',
  'blocked',
];

export function isQuotaAction(state: string): state is CleanupMarkState {
  return (QUOTA_ACTIONS as readonly string[]).includes(state);
}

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

/**
 * Whether the export can tell the account's age at all. A following file cut by a date range, or
 * one without follow dates, cannot. The limit then falls back to the standard one, but telemetry
 * sends no `is_young_account` rather than a `false` nobody measured.
 */
export function isAccountAgeKnown(params: {
  earliestFollowSeconds: number | null;
  truncatedRelationshipFile: RelationshipSkew;
}): boolean {
  const { earliestFollowSeconds, truncatedRelationshipFile } = params;
  return (
    truncatedRelationshipFile !== 'following' &&
    earliestFollowSeconds !== null &&
    earliestFollowSeconds > 0
  );
}

/** Instagram actions recorded today (local calendar day). */
export function countActionsToday(
  marks: ReadonlyMap<string, CleanupMarkRecord>,
  nowMs?: number,
  todayKeyOverride?: string
): number {
  const todayKey = todayKeyOverride ?? formatLocalDayKey(nowMs ?? Date.now());
  let count = 0;
  for (const record of marks.values()) {
    if (isQuotaAction(record.state) && record.dayKey === todayKey) {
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
  const usedToday = countActionsToday(marks, nowMs, todayKey);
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
