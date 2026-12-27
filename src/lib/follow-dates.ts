import type { BadgeKey, BadgeMap, DateZone, DateZones } from '@/core/types';

/** Badges whose date can reach a row. */
export const ROW_DATE_BADGES = [
  'followers',
  'following',
  'permanent',
  'pending',
] as const satisfies readonly BadgeKey[];

export type RowDateBadge = (typeof ROW_DATE_BADGES)[number];

export type DateLineKey = 'requested' | 'mutual' | 'following' | 'followers';

export interface DateLine {
  key: DateLineKey;
  seconds: number;
  zone: DateZone;
}

const REQUEST_BADGES = ['pending', 'permanent'] as const;

// A number on a badge without a zone cannot be placed on a calendar, so it is not a date.
export function datedSeconds(badges: BadgeMap, zones: DateZones, key: BadgeKey): number | null {
  const value = badges[key];
  const dated =
    typeof value === 'number' && Number.isInteger(value) && value > 0 && zones[key] !== undefined;
  return dated ? value : null;
}

/**
 * The date a row shows.
 *
 * @param by - The date the open list is built on. The row then shows that one or none: "over 5
 *   years" beside last month's date would contradict the list.
 */
export function pickDateLine(
  badges: BadgeMap,
  zones: DateZones,
  by: RowDateBadge | null = null
): DateLine | null {
  const line = (key: DateLineKey, badge: BadgeKey, seconds: number): DateLine => ({
    key,
    seconds,
    zone: zones[badge] as DateZone,
  });

  if (by !== null) {
    const seconds = datedSeconds(badges, zones, by);
    if (seconds === null) return null;
    return line(by === 'pending' || by === 'permanent' ? 'requested' : by, by, seconds);
  }

  for (const badge of REQUEST_BADGES) {
    const seconds = datedSeconds(badges, zones, badge);
    if (seconds !== null) return line('requested', badge, seconds);
  }

  const following = datedSeconds(badges, zones, 'following');
  const followers = datedSeconds(badges, zones, 'followers');
  if (following !== null && followers !== null) {
    return followers > following
      ? line('mutual', 'followers', followers)
      : line('mutual', 'following', following);
  }
  if (following !== null) return line('following', 'following', following);
  return followers !== null ? line('followers', 'followers', followers) : null;
}

/**
 * A stored record without `dateZones` was written before zones were kept, so its
 * dates cannot be shown until the file is uploaded again. Asked of a record that
 * was actually read: no record (loading, failed read) is never "stale".
 */
export function datesStale(record: { dateZones?: DateZones } | null): boolean {
  return record !== null && record.dateZones === undefined;
}

export type FollowDateFormatter = (seconds: number, zone: DateZone) => string;

const FORMAT_OPTIONS: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
};

export function createFollowDateFormatter(lang: string, viewerZone?: string): FollowDateFormatter {
  const make = (timeZone?: string) =>
    new Intl.DateTimeFormat(lang, { ...FORMAT_OPTIONS, timeZone });
  const local = make(viewerZone);
  const utc = make('UTC');
  return (seconds, zone) => (zone === 'utc' ? utc : local).format(seconds * 1000);
}
