import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const enqueueEvent = vi.fn();
const trackEvent = vi.fn();
const trackNavigating = vi.fn();
vi.mock('@/lib/stats/queue', () => ({
  enqueueEvent: (name: string, data?: unknown) => enqueueEvent(name, data),
  trackNavigating: (name: string, data?: unknown) => trackNavigating(name, data),
  flushEvents: () => undefined,
}));
vi.mock('@/lib/stats/core', () => ({
  trackEvent: (name: string, data?: unknown) => trackEvent(name, data),
  trackBeacon: () => undefined,
}));

import type { BadgeKey, FileExpectation } from '@/core/types';
import {
  ACCOUNT_COUNT_CAP,
  BADGE_COUNT_CAPS,
  ROW_COUNT_CAP,
  listCap,
} from '@/lib/stats/count-caps';
import { analytics } from '@/lib/stats/events';
import { filterTelemetry } from '@/lib/stats/filter-step-events';
import { BADGE_SOURCE_FILES, measuredBadgeCounts } from '@/lib/stats/upload-badge-counts';

/**
 * The p99 cap on every export-derived count (velum-cdpo 2026-12-08 §2, GH#233).
 *
 * An exact tail value — 267 085 followers — joined on the receiver to country,
 * device and time is a quasi-identifier for a public account. Each field is
 * clipped at a fixed constant before it leaves the browser. The test for every
 * field is the one the ruling names: ten times the cap in, the cap out.
 */

const lastPayload = (mock: ReturnType<typeof vi.fn>) =>
  mock.mock.calls.at(-1)?.[1] as Record<string, unknown>;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('the constants are the ruling, not a recomputation', () => {
  it('matches velum-cdpo 2026-12-08 §2 field by field', () => {
    expect(ACCOUNT_COUNT_CAP).toBe(26_000);
    expect(ROW_COUNT_CAP).toBe(19_000);
    expect(BADGE_COUNT_CAPS).toEqual({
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
    });
  });

  it('keeps the G1/G2 archetype thresholds below their caps', () => {
    // agg.graph_archetype: followers >= 5000 (G1), following >= 1500 (G2),
    // pending >= 50 (G3). A cap under a threshold would empty an archetype.
    expect(BADGE_COUNT_CAPS.followers).toBeGreaterThanOrEqual(10_000);
    expect(BADGE_COUNT_CAPS.following).toBeGreaterThanOrEqual(10_000);
    expect(BADGE_COUNT_CAPS.pending).toBeGreaterThan(50);
  });
});

describe('account_count: 10x the cap in, the cap out', () => {
  const big = ACCOUNT_COUNT_CAP * 10;

  it.each([
    ['file_upload_success', () => analytics.fileUploadSuccess(big, false), enqueueEvent],
    ['sample_data_load', () => analytics.sampleDataLoad(big, 12), trackEvent],
    [
      'rescue_plan_impression',
      () => analytics.rescuePlanImpression('high', 'large', big, 3),
      enqueueEvent,
    ],
    [
      'rescue_plan_tool_click',
      () => analytics.rescuePlanToolClick('t', 1, 'high', 'large', big),
      trackEvent,
    ],
    ['rescue_plan_dismiss', () => analytics.rescuePlanDismiss('high', 'large', big), trackEvent],
  ] as const)('%s', (_name, emit, mock) => {
    emit();
    expect(lastPayload(mock).account_count).toBe(ACCOUNT_COUNT_CAP);
  });

  it('passes a value under the cap through exactly', () => {
    analytics.fileUploadSuccess(972, false);
    expect(lastPayload(enqueueEvent).account_count).toBe(972);
  });
});

describe('count_<badge>: 10x the cap in, the cap out, on every badge', () => {
  const files: FileExpectation[] = [...new Set(Object.values(BADGE_SOURCE_FILES).flat())].map(
    name => ({ name, found: true }) as FileExpectation
  );
  const snake = (k: string) => k.replace(/[A-Z]/g, c => `_${c.toLowerCase()}`);

  it.each(Object.keys(BADGE_COUNT_CAPS) as BadgeKey[])('%s', badge => {
    const stats = { [badge]: BADGE_COUNT_CAPS[badge] * 10 };
    expect(measuredBadgeCounts(stats, files)[`count_${snake(badge)}`]).toBe(
      BADGE_COUNT_CAPS[badge]
    );
  });

  it('passes a value under the cap through exactly', () => {
    expect(measuredBadgeCounts({ restricted: 7 }, files).count_restricted).toBe(7);
  });
});

describe('row_count: 10x the cap in, the cap out', () => {
  const big = ROW_COUNT_CAP * 10;

  it.each([
    ['paywall_view', () => analytics.paywallView('en', 'export', big), enqueueEvent],
    ['paywall_dismiss', () => analytics.paywallDismiss('en', 'export', big), enqueueEvent],
    [
      'checkout_start',
      () => analytics.checkoutStart('en', 'export', 'month', big),
      trackNavigating,
    ],
    ['download', () => analytics.download('csv', big), trackEvent],
  ] as const)('%s', (_name, emit, mock) => {
    emit();
    expect(lastPayload(mock).row_count).toBe(ROW_COUNT_CAP);
  });

  it('passes a paid row_count under the cap through exactly', () => {
    // The paying sample is the tail; its values stay exact (§2, last bullet).
    analytics.download('csv', 14_332);
    expect(lastPayload(trackEvent).row_count).toBe(14_332);
  });
});

describe('list counts take the cap of the list they count', () => {
  it('a filter is a union, so a combination is capped at the sum of its badges', () => {
    expect(listCap(['restricted'])).toBe(200);
    expect(listCap(['close', 'restricted'])).toBe(670);
    expect(listCap(['followers', 'following', 'mutuals'])).toBe(ACCOUNT_COUNT_CAP);
    expect(listCap([])).toBe(ACCOUNT_COUNT_CAP);
  });

  it('search_perform: result_count by its filters, totals by account_count', () => {
    analytics.searchPerform(3, 2_000, 260_000, ['restricted'], 260_000);
    expect(lastPayload(enqueueEvent)).toMatchObject({
      result_count: 200,
      total_count: ACCOUNT_COUNT_CAP,
      unfiltered_count: ACCOUNT_COUNT_CAP,
      has_filters_active: true,
    });

    analytics.searchPerform(3, 260_000, 260_000, []);
    expect(lastPayload(enqueueEvent)).toMatchObject({
      result_count: ACCOUNT_COUNT_CAP,
      has_filters_active: false,
    });
  });

  it('filter_step: result_count and predicted_count by the combination', () => {
    filterTelemetry.step(
      {
        sessionId: 's',
        step: 1,
        badge: 'restricted',
        action: 'enable',
        source: 'stat_card',
        combination: 'close+restricted',
        predictedCount: 6_700,
        result: { count: 6_700, searchActive: false },
      },
      260_000
    );
    expect(lastPayload(enqueueEvent)).toMatchObject({
      result_count: 670,
      predicted_count: 670,
      total_count: ACCOUNT_COUNT_CAP,
    });
  });

  it('filter_anomaly: expected and actual by the combination', () => {
    filterTelemetry.anomaly(
      {
        kind: 'predicted_mismatch',
        step: {
          sessionId: 's',
          step: 1,
          badge: 'restricted',
          action: 'enable',
          source: 'stat_card',
          combination: 'restricted',
        },
        expected: 2_000,
        actual: 1_999,
      },
      260_000
    );
    expect(lastPayload(enqueueEvent)).toMatchObject({
      expected: 200,
      actual: 200,
      total_count: ACCOUNT_COUNT_CAP,
    });
  });
});

/**
 * The emitter tests above prove the fields that exist today. This proves the
 * next one: every property in scope, written anywhere in src/, is built by
 * `capCount(`. A new emitter that sends a raw count fails here, not in review.
 */
describe('no emitter sends an uncapped export count', () => {
  const SRC = resolve(__dirname, '../../..');
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap(e => {
      const p = join(dir, e.name);
      if (e.isDirectory()) return e.name === '__tests__' ? [] : files(p);
      return /\.tsx?$/.test(e.name) ? [p] : [];
    });
  const KEYS =
    /\b(account_count|row_count|total_count|result_count|predicted_count|unfiltered_count)\s*:\s*([^,}\n]+)/g;

  it('finds the property sites it is meant to guard (control)', () => {
    const hits = files(SRC).flatMap(f => [...readFileSync(f, 'utf8').matchAll(KEYS)]);
    expect(hits.length).toBeGreaterThanOrEqual(15);
  });

  it('builds every one with capCount', () => {
    const raw = files(SRC).flatMap(f => {
      const text = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      return [...text.matchAll(KEYS)]
        .filter(m => !/^(capCount\(|number\b)/.test(m[2].trim()))
        .map(m => `${relative(SRC, f)}: ${m[0].trim()}`);
    });
    expect(raw).toEqual([]);
  });

  it('builds count_<badge> with capCount', () => {
    const text = readFileSync(join(SRC, 'lib/stats/upload-badge-counts.ts'), 'utf8');
    expect(text).toMatch(/counts\[`count_\$\{snake\(badge\)\}`\] = capCount\(/);
  });
});
