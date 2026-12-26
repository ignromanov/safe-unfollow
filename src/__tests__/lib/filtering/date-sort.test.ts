import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AccountBadges, BadgeMap, DateZone, DateZones } from '@/core/types';
import {
  ROW_DATE_BADGES,
  anyRowDated,
  buildRowDays,
  sortByDay,
  type DateColumns,
  type DateOrder,
  type RowDateBadge,
} from '@/lib/filtering/date-sort';
import { pickDateLine } from '@/lib/follow-dates';
import { buildDateColumn } from '@/lib/indexeddb/date-column';

const DAY = 86_400;
const NOON = 1_700_000_000 - (1_700_000_000 % DAY) + DAY / 2;
const UTC: DateZones = { followers: 'utc', following: 'utc', permanent: 'utc', pending: 'utc' };

const toAccounts = (rows: BadgeMap[]): AccountBadges[] =>
  rows.map((badges, i) => ({ username: `user${i}`, badges }));

const toColumns = (rows: BadgeMap[]): DateColumns => {
  const accounts = toAccounts(rows);
  const columns: DateColumns = {};
  for (const badge of ROW_DATE_BADGES) {
    const column = buildDateColumn(accounts, badge);
    if (column) columns[badge] = column;
  }
  return columns;
};

const sorted = (
  rows: BadgeMap[],
  zones: DateZones,
  order: DateOrder,
  indices: number[] | null = null,
  by: RowDateBadge | null = null
) => {
  const days = buildRowDays(toColumns(rows), zones, rows.length, by);
  const result = sortByDay(days, indices, order);
  return { indices: Array.from(result.indices), dated: result.dated };
};

const partsIn = (timeZone: string) =>
  new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  });

/** The wall clock of `format`'s zone at an instant, written as if it were UTC. */
const wallClock = (format: Intl.DateTimeFormat, ms: number): number => {
  const part = Object.fromEntries(format.formatToParts(ms).map(p => [p.type, Number(p.value)]));
  return Date.UTC(part.year!, part.month! - 1, part.day!, part.hour, part.minute, part.second);
};

/**
 * Puts the viewer in a time zone. Setting TZ does nothing inside a vitest worker thread, so the one
 * method the sort reads the zone from is replaced.
 */
const viewFrom = (timeZone: string): Intl.DateTimeFormat => {
  const format = partsIn(timeZone);
  vi.spyOn(Date.prototype, 'getTimezoneOffset').mockImplementation(function (this: Date) {
    return (this.getTime() - wallClock(format, this.getTime())) / 60_000;
  });
  return format;
};

const inUtc = partsIn('UTC');

/** The day as the row prints it, found by the long way round: a calendar date per row. */
const shownDay = (
  badges: BadgeMap,
  zones: DateZones,
  viewer: Intl.DateTimeFormat,
  by: RowDateBadge | null
): number | null => {
  const line = pickDateLine(badges, zones, by);
  if (!line) return null;
  const clock = wallClock(line.zone === 'utc' ? inUtc : viewer, line.seconds * 1000);
  return Math.floor(clock / (DAY * 1000));
};

const byComparator = (
  rows: BadgeMap[],
  zones: DateZones,
  order: DateOrder,
  indices: number[],
  viewer: Intl.DateTimeFormat,
  by: RowDateBadge | null = null
): number[] => {
  const days = rows.map(row => shownDay(row, zones, viewer, by));
  return [...indices].sort((a, b) => {
    const dayA = days[a]!;
    const dayB = days[b]!;
    if (dayA === null || dayB === null) {
      return Number(dayA === null) - Number(dayB === null) || a - b;
    }
    return (order === 'oldest' ? dayA - dayB : dayB - dayA) || a - b;
  });
};

/** A small seeded generator, so a failure can be run again. */
const createRandom = (seed: number) => () => {
  seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
  return seed / 2_147_483_648;
};

describe('sortByDay over buildRowDays', () => {
  it('puts the oldest day first, or the newest', () => {
    const rows = [{ following: NOON }, { following: NOON - 2 * DAY }, { following: NOON - DAY }];
    expect(sorted(rows, UTC, 'oldest').indices).toEqual([1, 2, 0]);
    expect(sorted(rows, UTC, 'newest').indices).toEqual([0, 2, 1]);
  });

  it('keeps A to Z within one day in both directions, whatever the hour', () => {
    const rows = [{ following: NOON + 3600 }, { following: NOON }, { following: NOON - 3600 }];
    expect(sorted(rows, UTC, 'oldest').indices).toEqual([0, 1, 2]);
    expect(sorted(rows, UTC, 'newest').indices).toEqual([0, 1, 2]);
  });

  it('leaves rows without a date at the end in both directions, A to Z, and counts the others', () => {
    const rows: BadgeMap[] = [
      { following: true },
      { following: NOON },
      { followers: true },
      { following: NOON - DAY },
    ];
    expect(sorted(rows, UTC, 'oldest')).toEqual({ indices: [3, 1, 0, 2], dated: 2 });
    expect(sorted(rows, UTC, 'newest')).toEqual({ indices: [1, 3, 0, 2], dated: 2 });
  });

  it('sorts only the accounts of the list it is given', () => {
    const rows = [{ following: NOON }, { following: NOON - DAY }, { following: NOON - 2 * DAY }];
    expect(sorted(rows, UTC, 'oldest', [0, 2])).toEqual({ indices: [2, 0], dated: 2 });
  });

  it('does not count a badge whose dates have no zone, as the row does not show them', () => {
    expect(sorted([{ following: NOON }], {}, 'oldest')).toEqual({ indices: [0], dated: 0 });
  });

  it('answers an empty list with an empty list', () => {
    expect(sorted([{ following: NOON }], UTC, 'newest', [])).toEqual({ indices: [], dated: 0 });
  });

  describe.each(['UTC', 'America/New_York', 'Asia/Kolkata', 'Pacific/Kiritimati'])(
    'for a viewer in %s',
    viewerZone => {
      afterEach(() => vi.restoreAllMocks());

      it.each([1, 2, 3, 4, 5, 6])(
        'agrees with a comparator over the dates shown (seed %i)',
        seed => {
          const viewer = viewFrom(viewerZone);
          const random = createRandom(seed);
          const zone = (): DateZone => (random() < 0.5 ? 'utc' : 'local');
          const zones: DateZones = {};
          for (const badge of ROW_DATE_BADGES) if (random() < 0.85) zones[badge] = zone();

          // Three weeks around the November clock change in New York, so ties and days of 25 hours
          // both occur.
          const start = Date.UTC(2023, 9, 25) / 1000;
          const rows = Array.from({ length: 400 }, () => {
            const badges: BadgeMap = {};
            for (const badge of ROW_DATE_BADGES) {
              const roll = random();
              if (roll < 0.35) badges[badge] = start + Math.floor(random() * 21 * DAY);
              else if (roll < 0.5) badges[badge] = true;
            }
            return badges;
          });
          const some = rows.map((_, i) => i).filter(() => random() < 0.6);

          for (const order of ['oldest', 'newest'] as const) {
            expect(sorted(rows, zones, order).indices).toEqual(
              byComparator(rows, zones, order, [...rows.keys()], viewer)
            );
            expect(sorted(rows, zones, order, some).indices).toEqual(
              byComparator(rows, zones, order, some, viewer)
            );
            for (const by of ROW_DATE_BADGES) {
              expect(sorted(rows, zones, order, some, by).indices).toEqual(
                byComparator(rows, zones, order, some, viewer, by)
              );
            }
          }
        }
      );
    }
  );

  it('puts one instant on different days for viewers in different zones', () => {
    // 02:00 UTC is the evening before in New York, so there it ties with the row above it.
    const rows = [{ following: NOON }, { following: NOON - DAY / 2 + 7200 }];
    const local: DateZones = { following: 'local' };
    expect(sorted(rows, UTC, 'oldest').indices).toEqual([0, 1]);
    viewFrom('America/New_York');
    expect(sorted(rows, local, 'oldest').indices).toEqual([1, 0]);
    vi.restoreAllMocks();
  });
});

describe('anyRowDated', () => {
  const rows: BadgeMap[] = [
    { following: true },
    { following: NOON },
    { followers: true },
    { pending: NOON },
  ];
  const columns = toColumns(rows);

  it('is true for the whole file when any row has a date', () =>
    expect(anyRowDated(columns, UTC, null)).toBe(true));
  it('is true when one row of the list has a date', () =>
    expect(anyRowDated(columns, UTC, [0, 2, 3])).toBe(true));
  it('is false when none of the rows in the list has one', () =>
    expect(anyRowDated(columns, UTC, [0, 2])).toBe(false));
  it('is false for a badge without a zone', () =>
    expect(anyRowDated(columns, { following: 'utc' }, [0, 3])).toBe(false));
  it('is false for an empty list and for a file without dates', () => {
    expect(anyRowDated(columns, UTC, [])).toBe(false);
    expect(anyRowDated({}, UTC, null)).toBe(false);
  });
});
