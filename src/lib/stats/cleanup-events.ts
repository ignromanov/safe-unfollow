import type { CleanupMarkState } from '@/lib/cleanup/marks-db';

import { AnalyticsEvents } from './constants';
import { trackBeacon } from './core';
import { enqueueEvent } from './queue';

export type CleanupSessionCounts = Record<CleanupMarkState | 'later', number> & {
  fromQueue: number;
  fromList: number;
};

/**
 * v1.9 Cleanup Queue emitters called only from lazy `/results` chunks.
 * Deliberately NOT on `analytics` in `events.ts`: that object sits in the
 * byte-budgeted entry chunk (`perf:budget`), matching `resultsTelemetry` and
 * `proTelemetry`.
 *
 * `markSummary` is cumulative and superseding per `/results` visit (`seq`
 * increases each flush) and uses `trackBeacon` so page-hide flushes survive
 * unload. `quotaReached` uses `enqueueEvent`. Zero usernames, hashes, or dates
 * ever enter either payload.
 */
export const cleanupTelemetry = {
  markSummary: (counts: CleanupSessionCounts, visitId: string, seq: number): void => {
    trackBeacon(AnalyticsEvents.CLEANUP_MARK, {
      filter_session_id: visitId,
      seq,
      unfollowed: counts.unfollowed,
      removed: counts.removed,
      followed: counts.followed,
      blocked: counts.blocked,
      kept: counts.kept,
      gone: counts.gone,
      later: counts.later,
      from_queue: counts.fromQueue,
      from_list: counts.fromList,
    });
  },

  /**
   * One row per press. `surface` answers which of the two controls people use; `state` is the
   * chip's mark state, or `all` for the header link. No usernames, no counts.
   */
  markedToggle: (
    surface: 'header' | 'filters',
    state: CleanupMarkState | 'all',
    shown: boolean
  ): void => {
    enqueueEvent(AnalyticsEvents.CLEANUP_MARKED_TOGGLE, { surface, state, shown });
  },

  /** `null`: the export cannot tell the account's age, so the property is left out. */
  quotaReached: (isYoungAccount: boolean | null): void => {
    enqueueEvent(
      AnalyticsEvents.CLEANUP_QUOTA_REACHED,
      isYoungAccount === null ? {} : { is_young_account: isYoungAccount }
    );
  },
};
