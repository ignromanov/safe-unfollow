import type { ListStatus } from '@/hooks/useAccountFiltering';
import { useDelayedFlag } from '@/hooks/useDelayedFlag';

/** Past this the rows come without the marks: IndexedDB can hang without an error. */
export const MARKS_WAIT_MS = 1500;

/**
 * What the list draws. The rows wait for the reader's marks, because marks add a bar above them and
 * take rows out: arriving later they would move what is already being read.
 */
export function useRowsStatus(listStatus: ListStatus, marksPending: boolean): ListStatus {
  const waitedEnough = useDelayedFlag(marksPending, { delayMs: MARKS_WAIT_MS });
  return marksPending && !waitedEnough && listStatus !== 'error' ? 'loading' : listStatus;
}
