/**
 * Sorting a list of accounts by the date its rows show.
 *
 * The key is the calendar day `pickDateLine` puts on the row, so two rows that read the same day
 * are a tie, and a tie keeps the order it came in (A to Z). Rows without a date come last in both
 * directions. A counting sort over days does this in linear time and is stable by construction.
 */

import type { DateZone, DateZones } from '@/core/types';
import { ROW_DATE_BADGES, type RowDateBadge } from '@/lib/follow-dates';
import type { DateColumn } from '@/lib/indexeddb/date-column';

export type DateOrder = 'oldest' | 'newest';

export { ROW_DATE_BADGES, type RowDateBadge };

export type DateColumns = Partial<Record<RowDateBadge, DateColumn>>;

export interface DateSorted {
  indices: Uint32Array;
  /** How many of them have a date. They come first. */
  dated: number;
}

/** The value of a row without a date in the array `buildRowDays` returns. */
export const NO_DAY = -1;

const DAY_SECONDS = 86_400;

/** Days since the epoch of a date as the row prints it. */
function createDayReader(): (seconds: number, zone: DateZone) => number {
  // The viewer's UTC offset in seconds for each UTC day, or null when it changes within that day.
  // Without this a million rows would each cost a Date.
  const offsets = new Map<number, number | null>();
  const offsetAt = (seconds: number): number => -new Date(seconds * 1000).getTimezoneOffset() * 60;

  const dayOffset = (utcDay: number): number | null => {
    const known = offsets.get(utcDay);
    if (known !== undefined) return known;
    const start = offsetAt(utcDay * DAY_SECONDS);
    const end = offsetAt((utcDay + 1) * DAY_SECONDS - 1);
    const offset = start === end ? start : null;
    offsets.set(utcDay, offset);
    return offset;
  };

  return (seconds, zone) => {
    const utcDay = Math.floor(seconds / DAY_SECONDS);
    if (zone === 'utc') return utcDay;
    const offset = dayOffset(utcDay) ?? offsetAt(seconds);
    // A stored second is at least 1, so a viewer west of Greenwich can reach day -1, which is
    // NO_DAY. Such a date is a placeholder, and one day of error on it changes nothing.
    return Math.max(0, Math.floor((seconds + offset) / DAY_SECONDS));
  };
}

/**
 * The day on the row of every account in the file, `NO_DAY` where the row shows none. `by` is the
 * date the open list is built on, with the meaning it has in `pickDateLine`.
 */
export function buildRowDays(
  columns: DateColumns,
  zones: DateZones,
  totalAccounts: number,
  by: RowDateBadge | null = null
): Int32Array {
  const days = new Int32Array(totalAccounts).fill(NO_DAY);
  const dayOf = createDayReader();

  const write = (badge: RowDateBadge, wins?: (index: number, seconds: number) => boolean): void => {
    const column = columns[badge];
    const zone = zones[badge];
    if (!column || !zone) return;
    for (let k = 0; k < column.indices.length; k++) {
      const index = column.indices[k]!;
      const seconds = column.values[k]!;
      if (index < totalAccounts && (!wins || wins(index, seconds))) {
        days[index] = dayOf(seconds, zone);
      }
    }
  };

  if (by !== null) {
    write(by);
    return days;
  }

  write('followers');

  // A mutual follow shows the later of its two dates, and "following" on a tie. Both columns
  // ascend by index, so one pointer walks the followers alongside.
  const followers = zones.followers ? columns.followers : undefined;
  let f = 0;
  write('following', (index, seconds) => {
    if (!followers) return true;
    while (f < followers.indices.length && followers.indices[f]! < index) f++;
    return followers.indices[f] !== index || followers.values[f]! <= seconds;
  });

  // A request outranks a follow, and a pending one outranks a permanent one.
  write('permanent');
  write('pending');
  return days;
}

/** `indices` (ascending; null means every account) in the order of the days on their rows. */
export function sortByDay(
  days: Int32Array,
  indices: ArrayLike<number> | null,
  order: DateOrder
): DateSorted {
  const count = indices === null ? days.length : indices.length;
  const at = (i: number): number => (indices === null ? i : indices[i]!);

  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < count; i++) {
    const day = days[at(i)] ?? NO_DAY;
    if (day === NO_DAY) continue;
    if (day < low) low = day;
    if (day > high) high = day;
  }

  const undatedBucket = high < low ? 0 : high - low + 1;
  const bucketOf = (index: number): number => {
    const day = days[index] ?? NO_DAY;
    if (day === NO_DAY) return undatedBucket;
    return order === 'oldest' ? day - low : high - day;
  };

  const next = new Uint32Array(undatedBucket + 2);
  for (let i = 0; i < count; i++) next[bucketOf(at(i)) + 1]!++;
  for (let b = 1; b < next.length; b++) next[b]! += next[b - 1]!;
  const dated = next[undatedBucket]!;

  const sorted = new Uint32Array(count);
  for (let i = 0; i < count; i++) {
    const index = at(i);
    sorted[next[bucketOf(index)]!++] = index;
  }
  return { indices: sorted, dated };
}

/** Whether any row of the list (ascending; null means every account) shows a date. */
export function anyRowDated(
  columns: DateColumns,
  zones: DateZones,
  indices: ArrayLike<number> | null
): boolean {
  return ROW_DATE_BADGES.some(badge => {
    const column = zones[badge] ? columns[badge] : undefined;
    if (!column) return false;
    if (indices === null) return column.indices.length > 0;

    let a = 0;
    let b = 0;
    while (a < indices.length && b < column.indices.length) {
      const wanted = indices[a]!;
      const dated = column.indices[b]!;
      if (wanted === dated) return true;
      if (wanted < dated) a++;
      else b++;
    }
    return false;
  });
}
