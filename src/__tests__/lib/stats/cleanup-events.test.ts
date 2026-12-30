import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/stats/core', () => ({ trackBeacon: vi.fn() }));
vi.mock('@/lib/stats/queue', () => ({ enqueueEvent: vi.fn() }));

import { AnalyticsEvents } from '@/lib/stats/constants';
import { trackBeacon } from '@/lib/stats/core';
import { analytics } from '@/lib/stats/events';
import { enqueueEvent } from '@/lib/stats/queue';
import { cleanupTelemetry } from '@/lib/stats/cleanup-events';

const ZERO_COUNTS = {
  unfollowed: 0,
  removed: 0,
  followed: 0,
  cancelled: 0,
  blocked: 0,
  kept: 0,
  gone: 0,
  later: 0,
  fromQueue: 0,
  fromList: 0,
  returnShown: 0,
  returnAnswered: 0,
  returnNoChange: 0,
  pacePrompt: 0,
  paceContinue: 0,
};

describe('cleanupTelemetry', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('sends a cumulative mark summary via trackBeacon with only allowed numeric fields', () => {
    cleanupTelemetry.markSummary(
      {
        unfollowed: 7,
        removed: 2,
        followed: 1,
        cancelled: 2,
        blocked: 1,
        kept: 3,
        gone: 1,
        later: 2,
        fromQueue: 9,
        fromList: 4,
        returnShown: 3,
        returnAnswered: 2,
        returnNoChange: 1,
        pacePrompt: 1,
        paceContinue: 1,
      },
      'visit-42',
      2,
      {
        marks7d: '20-49',
        markedYesterday: true,
        isYoungAccount: false,
        inAppBrowser: true,
        marksUnavailable: false,
      }
    );

    expect(trackBeacon).toHaveBeenCalledTimes(1);
    expect(trackBeacon).toHaveBeenCalledWith(AnalyticsEvents.CLEANUP_MARK, {
      filter_session_id: 'visit-42',
      seq: 2,
      unfollowed: 7,
      removed: 2,
      followed: 1,
      cancelled: 2,
      blocked: 1,
      kept: 3,
      gone: 1,
      later: 2,
      from_queue: 9,
      from_list: 4,
      return_shown: 3,
      return_answered: 2,
      return_no_change: 1,
      pace_prompt: 1,
      pace_continue: 1,
      marks_7d: '20-49',
      marked_yesterday: true,
      is_young_account: false,
      in_app_browser: true,
      marks_unavailable: false,
    });
  });

  it('leaves out marks_7d, marked_yesterday and is_young_account when they are unknown', () => {
    cleanupTelemetry.markSummary(ZERO_COUNTS, 'visit-1', 0, {
      inAppBrowser: false,
      marksUnavailable: true,
    });

    const payload = vi.mocked(trackBeacon).mock.calls[0]![1] as Record<string, unknown>;
    expect(payload).not.toHaveProperty('marks_7d');
    expect(payload).not.toHaveProperty('marked_yesterday');
    expect(payload).not.toHaveProperty('is_young_account');
    expect(payload.marks_unavailable).toBe(true);
    expect(payload.in_app_browser).toBe(false);
  });

  it('keeps marked_yesterday false when it was measured and no mark carries yesterday', () => {
    cleanupTelemetry.markSummary(ZERO_COUNTS, 'visit-1', 0, {
      marks7d: '0',
      markedYesterday: false,
      inAppBrowser: false,
      marksUnavailable: false,
    });

    const payload = vi.mocked(trackBeacon).mock.calls[0]![1] as Record<string, unknown>;
    expect(payload.marks_7d).toBe('0');
    expect(payload.marked_yesterday).toBe(false);
  });

  it('queues cleanup_quota_reached via enqueueEvent with is_young_account boolean', () => {
    cleanupTelemetry.quotaReached(true);
    cleanupTelemetry.quotaReached(false);

    expect(enqueueEvent).toHaveBeenCalledTimes(2);
    expect(enqueueEvent).toHaveBeenNthCalledWith(1, AnalyticsEvents.CLEANUP_QUOTA_REACHED, {
      is_young_account: true,
    });
    expect(enqueueEvent).toHaveBeenNthCalledWith(2, AnalyticsEvents.CLEANUP_QUOTA_REACHED, {
      is_young_account: false,
    });
  });

  it('omits is_young_account when the export cannot tell the account age', () => {
    cleanupTelemetry.quotaReached(null);

    expect(enqueueEvent).toHaveBeenCalledWith(AnalyticsEvents.CLEANUP_QUOTA_REACHED, {});
  });

  it('queues cleanup_marked_toggle with the surface, the state and whether rows are now shown', () => {
    cleanupTelemetry.markedToggle('header', 'all', true);
    cleanupTelemetry.markedToggle('filters', 'kept', false);

    expect(enqueueEvent).toHaveBeenNthCalledWith(1, AnalyticsEvents.CLEANUP_MARKED_TOGGLE, {
      surface: 'header',
      state: 'all',
      shown: true,
    });
    expect(enqueueEvent).toHaveBeenNthCalledWith(2, AnalyticsEvents.CLEANUP_MARKED_TOGGLE, {
      surface: 'filters',
      state: 'kept',
      shown: false,
    });
  });

  it('queues cleanup_open with the surface only', () => {
    cleanupTelemetry.queueOpen('list_header');

    expect(enqueueEvent).toHaveBeenCalledWith(AnalyticsEvents.CLEANUP_OPEN, {
      surface: 'list_header',
    });
  });

  it('adds the id of a ready-made list, and nothing else about it', () => {
    cleanupTelemetry.queueOpen('list_header', 'pendingOver1y');

    expect(enqueueEvent).toHaveBeenCalledWith(AnalyticsEvents.CLEANUP_OPEN, {
      surface: 'list_header',
      ready_made: 'pendingOver1y',
    });
  });

  it('keeps cleanup emitters off the entry-chunk analytics object', () => {
    expect('cleanupMark' in analytics).toBe(false);
    expect('cleanupQuotaReached' in analytics).toBe(false);
  });
});
