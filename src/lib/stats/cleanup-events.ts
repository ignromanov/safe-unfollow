import type { CleanupMarkState } from '@/lib/cleanup/marks-db';
import type { Marks7dBucket } from '@/lib/cleanup/telemetry-window';
import type { ReadyMadeId } from '@/lib/results/ready-made';

import { AnalyticsEvents } from './constants';
import { trackBeacon } from './core';
import { enqueueEvent } from './queue';

/** Where the way into the queue stands: the action row above the list. */
export type CleanupInviteSurface = 'list_header';

export type CleanupSessionCounts = Record<CleanupMarkState | 'later', number> & {
  fromQueue: number;
  fromList: number;
  returnShown: number;
  returnAnswered: number;
  returnNoChange: number;
  pacePrompt: number;
  paceContinue: number;
};

/**
 * What the visit knows beyond its counters. `undefined` means not measured and the property is
 * left out, never sent as `0` or `false`: marks the browser could not read, an export that
 * cannot tell the account's age.
 */
export interface CleanupVisitContext {
  marks7d?: Marks7dBucket;
  markedYesterday?: boolean;
  isYoungAccount?: boolean;
  inAppBrowser: boolean;
  marksUnavailable: boolean;
}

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
  markSummary: (
    counts: CleanupSessionCounts,
    visitId: string,
    seq: number,
    context: CleanupVisitContext
  ): void => {
    trackBeacon(AnalyticsEvents.CLEANUP_MARK, {
      filter_session_id: visitId,
      seq,
      unfollowed: counts.unfollowed,
      removed: counts.removed,
      followed: counts.followed,
      cancelled: counts.cancelled,
      blocked: counts.blocked,
      kept: counts.kept,
      gone: counts.gone,
      later: counts.later,
      from_queue: counts.fromQueue,
      from_list: counts.fromList,
      return_shown: counts.returnShown,
      return_answered: counts.returnAnswered,
      return_no_change: counts.returnNoChange,
      pace_prompt: counts.pacePrompt,
      pace_continue: counts.paceContinue,
      ...(context.marks7d === undefined ? {} : { marks_7d: context.marks7d }),
      ...(context.markedYesterday === undefined
        ? {}
        : { marked_yesterday: context.markedYesterday }),
      ...(context.isYoungAccount === undefined ? {} : { is_young_account: context.isYoungAccount }),
      in_app_browser: context.inAppBrowser,
      marks_unavailable: context.marksUnavailable,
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

  /**
   * One row per press on the way into the queue. Of a ready-made list it names the id, one of a
   * fixed set, and never its size; the whole "Not following back" leaves the property out.
   */
  queueOpen: (surface: CleanupInviteSurface, readyMade?: ReadyMadeId): void => {
    enqueueEvent(AnalyticsEvents.CLEANUP_OPEN, {
      surface,
      ...(readyMade === undefined ? {} : { ready_made: readyMade }),
    });
  },

  /** `null`: the export cannot tell the account's age, so the property is left out. */
  quotaReached: (isYoungAccount: boolean | null): void => {
    enqueueEvent(
      AnalyticsEvents.CLEANUP_QUOTA_REACHED,
      isYoungAccount === null ? {} : { is_young_account: isYoungAccount }
    );
  },
};
