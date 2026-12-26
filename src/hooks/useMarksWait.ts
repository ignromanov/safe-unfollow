import type { CleanupEntry } from '@/components/results/cleanup-entry';
import type { ListStatus } from '@/hooks/useAccountFiltering';
import { useDelayedFlag } from '@/hooks/useDelayedFlag';

/** Past this the page stops waiting for the marks: IndexedDB can hang without an error. */
export const MARKS_WAIT_MS = 1500;

/**
 * What the list and the row of actions draw while the reader's marks are read. Both wait, because
 * the marks move them: they add a bar above the rows and take rows out, and they decide whether the
 * cleanup button is there. Past the limit the rows come without marks and the button's place goes;
 * an answer that comes later still brings the button.
 */
export function useMarksWait(
  listStatus: ListStatus,
  entry: CleanupEntry
): { rowsStatus: ListStatus; cleanupEntry: CleanupEntry } {
  const pending = entry === 'loading';
  const waitedEnough = useDelayedFlag(pending, { delayMs: MARKS_WAIT_MS });
  if (!pending) return { rowsStatus: listStatus, cleanupEntry: entry };
  if (waitedEnough) return { rowsStatus: listStatus, cleanupEntry: null };
  return { rowsStatus: listStatus === 'error' ? 'error' : 'loading', cleanupEntry: entry };
}
