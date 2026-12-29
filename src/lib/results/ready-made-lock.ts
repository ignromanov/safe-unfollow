import { PAYWALL_MIN_ROWS } from '@/lib/export/free-tier';
import type { ReadyMadeCounts, ReadyMadeId } from './ready-made';

/** Names of a long ready-made list that are free to see. Its size always is. */
export const FREE_READY_MADE_NAMES = 3;

/**
 * How many accounts the list holds when only its first names are free, or `null` when it is open
 * whole: no ready-made list, a reader with Pro, or a list as short as the export hands over whole.
 *
 * Only the shortcut is sold. The same accounts are in the parent list, which is free in full.
 */
export function lockedListSize(
  readyMade: ReadyMadeId | null,
  counts: ReadyMadeCounts | null,
  hasPro: boolean
): number | null {
  if (readyMade === null || hasPro) return null;
  const size = counts?.[readyMade] ?? 0;
  return size > PAYWALL_MIN_ROWS ? size : null;
}
