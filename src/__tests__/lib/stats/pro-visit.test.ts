import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { proTelemetry } from '@/lib/stats/pro-events';
import { PRO_LAST_VISIT_KEY, bucketDaysSince, recordProVisit } from '@/lib/stats/pro-visit';

vi.mock('@/lib/stats/pro-events', () => ({ proTelemetry: { visit: vi.fn() } }));

/** Local wall-clock time, so the calendar-day boundaries are the reader's own. */
function local(y: number, m: number, d: number, h = 12, min = 0): number {
  return new Date(y, m - 1, d, h, min).getTime();
}

const NOW = local(2026, 11, 29, 12, 0);
const DAY = 24 * 60 * 60 * 1000;

describe('bucketDaysSince', () => {
  it('has no bucket for a browser with no previous visit', () => {
    expect(bucketDaysSince(null, NOW)).toBeUndefined();
  });

  it('counts calendar days, not 24-hour periods', () => {
    expect(bucketDaysSince(local(2026, 11, 29, 0, 1), NOW)).toBe('0');
    expect(bucketDaysSince(local(2026, 11, 28, 23, 59), local(2026, 11, 29, 0, 1))).toBe('1');
  });

  it.each([
    [3, '2-3'],
    [7, '4-7'],
    [8, '8-14'],
    [14, '8-14'],
    [15, '15-30'],
    [30, '15-30'],
    [31, '30+'],
  ])('puts %i days ago in %s', (days, bucket) => {
    expect(bucketDaysSince(NOW - days * DAY, NOW)).toBe(bucket);
  });

  // The clock ran fast at the previous visit: a negative gap measures nothing.
  it('has no bucket for a previous visit in the future', () => {
    expect(bucketDaysSince(NOW + DAY, NOW)).toBeUndefined();
  });
});

describe('recordProVisit', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('sends one event per visit, the first with no bucket', () => {
    recordProVisit('month');
    recordProVisit('month');

    expect(vi.mocked(proTelemetry.visit)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(proTelemetry.visit)).toHaveBeenCalledWith('month');
    expect(localStorage.getItem(PRO_LAST_VISIT_KEY)).toBe(String(NOW));
  });

  // A visit ends after 30 minutes without a Pro page load, as Umami defines a
  // session — not when a tab's sessionStorage ends. Phones keep tabs (and their
  // sessionStorage) alive for days, so a tab-lifetime unit would miss the
  // reader who comes back to the same open tab.
  it('counts a return to the same open tab after 30 minutes away', () => {
    localStorage.setItem(PRO_LAST_VISIT_KEY, String(NOW - 31 * 60 * 1000));
    sessionStorage.setItem('su-pro-visit-sent', '1');

    recordProVisit('month');

    expect(vi.mocked(proTelemetry.visit)).toHaveBeenCalledWith('month', '0');
  });

  // Two tabs opened in one sitting are one visit.
  it('does not count a page load within 30 minutes of the last one', () => {
    localStorage.setItem(PRO_LAST_VISIT_KEY, String(NOW - 10 * 60 * 1000));

    recordProVisit('month');

    expect(vi.mocked(proTelemetry.visit)).not.toHaveBeenCalled();
    expect(localStorage.getItem(PRO_LAST_VISIT_KEY)).toBe(String(NOW));
  });

  it('sends the days since the previous visit on a new visit', () => {
    localStorage.setItem(PRO_LAST_VISIT_KEY, String(NOW - 3 * DAY));

    recordProVisit('year');

    expect(vi.mocked(proTelemetry.visit)).toHaveBeenCalledWith('year', '2-3');
  });

  it('treats a corrupt previous-visit value as a first visit', () => {
    localStorage.setItem(PRO_LAST_VISIT_KEY, 'garbage');

    recordProVisit('lifetime');

    expect(vi.mocked(proTelemetry.visit)).toHaveBeenCalledWith('lifetime');
  });

  // Without the per-visit flag "once a visit" cannot be promised, and an
  // inflated return rate is worse than a missing one.
  // jsdom's Storage does not dispatch through Storage.prototype, so the object
  // is replaced (same as locale-hint.test.ts).
  it('sends nothing, and does not throw, when storage refuses', () => {
    const real = window.localStorage;
    const refuse = (): never => {
      throw new DOMException('denied', 'SecurityError');
    };
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: { getItem: () => null, setItem: refuse, removeItem: refuse, clear: refuse },
    });
    try {
      expect(() => recordProVisit('month')).not.toThrow();
      expect(vi.mocked(proTelemetry.visit)).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(window, 'localStorage', { configurable: true, value: real });
    }
  });
});
