import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/stats/core', () => ({ trackBeacon: vi.fn() }));
vi.mock('@/lib/stats/queue', () => ({ enqueueEvent: vi.fn() }));

import { AnalyticsEvents } from '@/lib/stats/constants';
import { trackBeacon } from '@/lib/stats/core';
import { analytics } from '@/lib/stats/events';
import { enqueueEvent } from '@/lib/stats/queue';
import { cleanupTelemetry } from '@/lib/stats/cleanup-events';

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
        blocked: 1,
        kept: 3,
        gone: 1,
        later: 2,
        fromQueue: 9,
        fromList: 4,
      },
      'visit-42',
      2
    );

    expect(trackBeacon).toHaveBeenCalledTimes(1);
    expect(trackBeacon).toHaveBeenCalledWith(AnalyticsEvents.CLEANUP_MARK, {
      filter_session_id: 'visit-42',
      seq: 2,
      unfollowed: 7,
      removed: 2,
      followed: 1,
      blocked: 1,
      kept: 3,
      gone: 1,
      later: 2,
      from_queue: 9,
      from_list: 4,
    });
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

  it('keeps cleanup emitters off the entry-chunk analytics object', () => {
    expect('cleanupMark' in analytics).toBe(false);
    expect('cleanupQuotaReached' in analytics).toBe(false);
  });
});
