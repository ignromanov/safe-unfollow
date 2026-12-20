import { useCallback, useState } from 'react';

import type { ParseWarning } from '@/core/types';

/**
 * Whether the reader has left this error. It keeps the warnings themselves and not a flag: each
 * failed upload brings a new array, so the next failure shows without anyone resetting anything.
 *
 * Calling up the waiting block (`calls`) leaves the error too: the two never share the page.
 */
export function useDismissedError(
  warnings: ParseWarning[] | undefined,
  calls: number
): [isDismissed: boolean, dismiss: () => void] {
  const [dismissed, setDismissed] = useState<ParseWarning[]>();
  const [seenCalls, setSeenCalls] = useState(calls);
  if (calls !== seenCalls) {
    setSeenCalls(calls);
    setDismissed(warnings);
  }
  const dismiss = useCallback(() => setDismissed(warnings), [warnings]);
  return [warnings !== undefined && warnings === dismissed, dismiss];
}
