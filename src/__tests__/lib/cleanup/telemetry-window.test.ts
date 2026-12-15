import { afterEach, describe, expect, it, vi } from 'vitest';

import { formatLocalDayKey, type CleanupMarkRecord } from '@/lib/cleanup/marks-db';
import {
  bucketMarks7d,
  countMarksInLastDays,
  hasMarkOnPreviousDay,
  lastLocalDayKeys,
} from '@/lib/cleanup/telemetry-window';

const NOW = new Date(2026, 11, 14, 15, 0, 0).getTime();
const DAY_MS = 86_400_000;

function marksOn(...dayOffsets: number[]): Map<string, CleanupMarkRecord> {
  const map = new Map<string, CleanupMarkRecord>();
  dayOffsets.forEach((offset, i) => {
    const at = new Date(2026, 11, 14 - offset, 12, 0, 0).getTime();
    map.set(`user${i}`, {
      state: 'unfollowed',
      dayKey: formatLocalDayKey(at),
    } as CleanupMarkRecord);
  });
  return map;
}

describe('bucketMarks7d', () => {
  it.each([
    [0, '0'],
    [1, '1-4'],
    [4, '1-4'],
    [5, '5-19'],
    [19, '5-19'],
    [20, '20-49'],
    [49, '20-49'],
    [50, '50-199'],
    [199, '50-199'],
    [200, '200+'],
    [5000, '200+'],
  ])('puts %i marks in %s', (count, bucket) => {
    expect(bucketMarks7d(count)).toBe(bucket);
  });
});

describe('lastLocalDayKeys', () => {
  afterEach(() => vi.useRealTimers());

  it('lists today and the six days before it, by local calendar', () => {
    expect(lastLocalDayKeys(NOW, 7)).toEqual([
      '2026-12-14',
      '2026-12-13',
      '2026-12-12',
      '2026-12-11',
      '2026-12-10',
      '2026-12-09',
      '2026-12-08',
    ]);
  });

  it('crosses a month and a year boundary', () => {
    const jan2 = new Date(2027, 0, 2, 0, 30, 0).getTime();
    expect(lastLocalDayKeys(jan2, 4)).toEqual([
      '2027-01-02',
      '2027-01-01',
      '2026-12-31',
      '2026-12-30',
    ]);
  });

  it('does not skip or repeat a day over a 23-hour or 25-hour day', () => {
    const keys = lastLocalDayKeys(new Date(2026, 2, 30, 0, 10, 0).getTime(), 10);
    expect(new Set(keys).size).toBe(10);
    const expected = Array.from({ length: 10 }, (_, i) =>
      formatLocalDayKey(new Date(2026, 2, 30 - i, 12, 0, 0).getTime())
    );
    expect(keys).toEqual(expected);
  });
});

describe('countMarksInLastDays', () => {
  it('counts today and day 7 back-to-today, excludes the eighth day', () => {
    const marks = marksOn(0, 6, 7, 8, 30);
    expect(countMarksInLastDays(marks, NOW, 7)).toBe(2);
  });

  it('is zero for an empty store', () => {
    expect(countMarksInLastDays(new Map(), NOW, 7)).toBe(0);
  });

  it('counts every record, whatever its mark type', () => {
    const marks = marksOn(1, 2);
    marks.set('kept-one', {
      state: 'kept',
      dayKey: formatLocalDayKey(NOW - DAY_MS),
    } as CleanupMarkRecord);
    expect(countMarksInLastDays(marks, NOW, 7)).toBe(3);
  });
});

describe('hasMarkOnPreviousDay', () => {
  it('is true when a record carries yesterday', () => {
    expect(hasMarkOnPreviousDay(marksOn(1), NOW)).toBe(true);
  });

  it('is false when only today and older days hold marks', () => {
    expect(hasMarkOnPreviousDay(marksOn(0, 2, 5), NOW)).toBe(false);
  });
});
