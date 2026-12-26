import type { DateZone } from '@/core/types';

/** A day as the reader sees it on a row. `month` is 1–12. */
export interface CalendarDay {
  year: number;
  month: number;
  day: number;
}

/** The day a stored date is shown as: in UTC or in the viewer's zone, by the badge's `dateZones`. */
export function dayOf(seconds: number, zone: DateZone): CalendarDay {
  const date = new Date(seconds * 1000);
  return zone === 'utc'
    ? { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() }
    : { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
}

/** The first Unix second of a day in that zone. */
export function startOfDay({ year, month, day }: CalendarDay, zone: DateZone): number {
  const ms =
    zone === 'utc' ? Date.UTC(year, month - 1, day) : new Date(year, month - 1, day).getTime();
  return ms / 1000;
}

/** Counted in UTC, so a clock change cannot move the day. A negative number goes forward. */
export function minusDays({ year, month, day }: CalendarDay, days: number): CalendarDay {
  return dayOf(Date.UTC(year, month - 1, day - days) / 1000, 'utc');
}

/** The same date years earlier; 29 February becomes 28 in a common year. */
export function minusYears({ year, month, day }: CalendarDay, years: number): CalendarDay {
  const target = year - years;
  const lastOfMonth = new Date(Date.UTC(target, month, 0)).getUTCDate();
  return { year: target, month, day: Math.min(day, lastOfMonth) };
}

export function earlierDay(a: CalendarDay, b: CalendarDay): CalendarDay {
  return startOfDay(a, 'utc') <= startOfDay(b, 'utc') ? a : b;
}
