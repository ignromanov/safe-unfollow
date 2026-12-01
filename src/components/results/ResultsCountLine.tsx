import { useState } from 'react';

import type { ListStatus } from '@/hooks/useAccountFiltering';

import { CountLineSkeleton } from '../SkeletonLoader';

interface ResultsCountLineProps {
  /** The line for the list on screen now (`describeSelection`). */
  stateLine: string;
  listStatus: ListStatus;
  /** Counts and caveats have been read; before that no count is shown. */
  initialReady: boolean;
}

/** null draws the skeleton. In error the line says "—": nothing is loading, so nothing moves. */
function countLineText(
  ready: boolean,
  stateLine: string,
  listStatus: ListStatus,
  initialReady: boolean,
  held: string | null
): string | null {
  if (ready) return stateLine;
  if (listStatus === 'error') return '—';
  if (listStatus === 'refreshing' && initialReady) return held;
  return null;
}

/**
 * "Showing N of M": the visible count and the page's one live region.
 *
 * While the first answer is pending it is a skeleton and the region is empty, so nothing is
 * announced; the region stays mounted, so the first real count IS announced, once. While a
 * new selection computes (`refreshing`) it keeps the last ready line rather than a count
 * computed from the previous list against the new selection.
 */
export function ResultsCountLine({ stateLine, listStatus, initialReady }: ResultsCountLineProps) {
  const ready = initialReady && listStatus === 'ready';
  const [held, setHeld] = useState<string | null>(ready ? stateLine : null);
  if (ready && held !== stateLine) setHeld(stateLine);

  const text = countLineText(ready, stateLine, listStatus, initialReady, held);

  return (
    <div className="min-w-0">
      {text === null && <CountLineSkeleton />}
      <p
        aria-live="polite"
        aria-atomic="true"
        // `text-zinc-500` had no dark variant and measured 4.20:1 on the dark background — under
        // the 4.5:1 floor. The semantic token is 4.72:1 light / 9.12:1 dark, and it is what the
        // export caption opposite it in this row uses.
        className="text-sm font-semibold text-muted-foreground"
      >
        {text}
      </p>
    </div>
  );
}
