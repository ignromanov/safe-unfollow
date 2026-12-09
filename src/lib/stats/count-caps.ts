import type { BadgeKey } from '@/core/types';

/**
 * The p99 cap on every export-derived count that leaves the browser
 * (velum-cdpo 2026-12-08 §2, GH#233).
 *
 * An exact tail value, such as 267 085 followers, joined on the receiver to
 * country, device and time narrows to a handful of public accounts. Clipping it
 * at a fixed constant keeps every value a typical upload produces exact and
 * collapses the identifying tail into one bucket.
 *
 * Constants, set once from the measured p99 (2026-08-30 → 12-08) and never
 * recomputed: each change would be a new series boundary in
 * `analytics/measurement-boundaries.md`. The floor of 10 000 on followers and
 * following keeps the G1 archetype threshold under the cap.
 */
export const ACCOUNT_COUNT_CAP = 26_000;
export const ROW_COUNT_CAP = 19_000;

export const BADGE_COUNT_CAPS: Readonly<Record<BadgeKey, number>> = {
  followers: 14_000,
  following: 10_000,
  notFollowedBack: 11_000,
  mutuals: 4_600,
  notFollowingBack: 3_700,
  pending: 3_300,
  unfollowed: 2_600,
  dismissed: 2_600,
  permanent: 2_000,
  close: 470,
  restricted: 200,
};

export const capCount = (count: number, cap: number): number => Math.min(count, cap);

/**
 * The cap of a filtered list. Filters are a union (`filterAccountsByBadges`),
 * so a list is at most the sum of its badges' caps, and never above the
 * account total's. No badge, or one this table does not know, is the whole file.
 */
export function listCap(badges: Iterable<string>): number {
  let sum = 0;
  for (const badge of badges) sum += BADGE_COUNT_CAPS[badge as BadgeKey] ?? ACCOUNT_COUNT_CAP;
  return sum === 0 ? ACCOUNT_COUNT_CAP : Math.min(sum, ACCOUNT_COUNT_CAP);
}
