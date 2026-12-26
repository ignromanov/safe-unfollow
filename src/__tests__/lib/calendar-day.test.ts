import { dayOf, earlierDay, minusDays, minusYears, startOfDay } from '@/lib/calendar-day';
import { describe, expect, it } from 'vitest';

const d = (year: number, month: number, day: number) => ({ year, month, day });
const localSeconds = (y: number, m: number, day: number, h = 0) =>
  new Date(y, m - 1, day, h).getTime() / 1000;

describe('calendar-day', () => {
  it('should read a utc date in UTC and a local date in the viewer zone', () => {
    expect(dayOf(1704067200, 'utc')).toEqual(d(2024, 1, 1)); // 2024-01-01T00:00Z
    expect(dayOf(localSeconds(2024, 1, 1, 23), 'local')).toEqual(d(2024, 1, 1));
  });

  it('should start a day at its first second', () => {
    expect(startOfDay(d(2024, 1, 1), 'utc')).toBe(1704067200);
    expect(startOfDay(d(2024, 1, 1), 'local')).toBe(localSeconds(2024, 1, 1));
  });

  it.each(['utc', 'local'] as const)(
    'should put the second before a day into the day before (%s)',
    zone => {
      const start = startOfDay(d(2026, 3, 29), zone);
      expect(dayOf(start, zone)).toEqual(d(2026, 3, 29));
      expect(dayOf(start - 1, zone)).toEqual(d(2026, 3, 28));
    }
  );

  it('should cross months and years by days', () => {
    expect(minusDays(d(2026, 12, 26), 30)).toEqual(d(2026, 11, 26));
    expect(minusDays(d(2026, 12, 31), -1)).toEqual(d(2027, 1, 1));
  });

  it('should clamp 29 February to 28 in a common year', () => {
    expect(minusYears(d(2028, 2, 29), 3)).toEqual(d(2025, 2, 28));
    expect(minusYears(d(2028, 2, 29), 4)).toEqual(d(2024, 2, 29));
  });

  it('should pick the earlier day', () => {
    expect(earlierDay(d(2026, 2, 1), d(2025, 12, 31))).toEqual(d(2025, 12, 31));
    expect(earlierDay(d(2025, 12, 31), d(2026, 2, 1))).toEqual(d(2025, 12, 31));
  });
});
