import { formatLocalDayKey, type CleanupMarkRecord } from './marks-db';

export type Marks7dBucket = '0' | '1-4' | '5-19' | '20-49' | '50-199' | '200+';

/** Bucket edges sit on the stop/go thresholds (5 and 20), so nothing the decision needs is lost. */
export function bucketMarks7d(count: number): Marks7dBucket {
  if (count <= 0) return '0';
  if (count < 5) return '1-4';
  if (count < 20) return '5-19';
  if (count < 50) return '20-49';
  if (count < 200) return '50-199';
  return '200+';
}

/**
 * Local calendar day keys, today first. Each key is built from the calendar date at noon, so a
 * 23- or 25-hour day cannot skip or repeat one.
 */
function localDayKeyBack(nowMs: number, back: number): string {
  const now = new Date(nowMs);
  return formatLocalDayKey(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - back, 12).getTime()
  );
}

export function lastLocalDayKeys(nowMs: number, days: number): string[] {
  return Array.from({ length: days }, (_, back) => localDayKeyBack(nowMs, back));
}

export function countMarksInLastDays(
  marks: ReadonlyMap<string, CleanupMarkRecord>,
  nowMs: number,
  days: number
): number {
  const window = new Set(lastLocalDayKeys(nowMs, days));
  let count = 0;
  for (const record of marks.values()) {
    if (window.has(record.dayKey)) count++;
  }
  return count;
}

export function hasMarkOnPreviousDay(
  marks: ReadonlyMap<string, CleanupMarkRecord>,
  nowMs: number
): boolean {
  const yesterday = localDayKeyBack(nowMs, 1);
  for (const record of marks.values()) {
    if (record.dayKey === yesterday) return true;
  }
  return false;
}
