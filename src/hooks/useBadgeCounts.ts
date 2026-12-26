import type { BadgeKey } from '@/core/types';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { useCallback, useEffect, useRef, useState } from 'react';

/** Whether the four all-time badge counts (`filterCounts`) are the answer yet. */
export type CountsStatus = 'loading' | 'ready' | 'error';

/** All-time badge counts of one file, read from IndexedDB. */
export function useBadgeCounts(fileHash: string | null): {
  filterCounts: Record<BadgeKey, number>;
  countsStatus: CountsStatus;
  retryCounts: () => void;
} {
  const [filterCounts, setFilterCounts] = useState<Record<BadgeKey, number>>(
    {} as Record<BadgeKey, number>
  );

  // Which file the status belongs to: a status read for the previous file is `loading` for
  // this one, in the very render the hash changes — no effect has to run first.
  const [counts, setCounts] = useState<{ hash: string | null; status: CountsStatus }>({
    hash: null,
    status: 'loading',
  });
  const [countsAttempt, setCountsAttempt] = useState(0);
  const countsInFlightRef = useRef(false);

  useEffect(() => {
    if (!fileHash) return;
    let cancelled = false;
    countsInFlightRef.current = true;
    setCounts({ hash: fileHash, status: 'loading' });

    // One silent retry: a single failed IndexedDB read is common enough on a cold open
    // that it should not reach the reader as an error.
    const read = () => indexedDBService.getBadgeStats(fileHash);
    read()
      .catch(() => read())
      .then(
        stats => {
          if (cancelled) return;
          setFilterCounts(stats);
          setCounts({ hash: fileHash, status: 'ready' });
        },
        error => {
          console.error(error);
          // filterCounts keeps whatever it held: useFilterSteps reads it.
          if (!cancelled) setCounts({ hash: fileHash, status: 'error' });
        }
      )
      .finally(() => {
        if (!cancelled) countsInFlightRef.current = false;
      });

    return () => {
      cancelled = true;
      countsInFlightRef.current = false;
    };
  }, [fileHash, countsAttempt]);

  const countsStatus: CountsStatus = counts.hash === fileHash ? counts.status : 'loading';

  const retryCounts = useCallback(() => {
    // A double tap on the retry control must not start a second read.
    if (countsInFlightRef.current) return;
    countsInFlightRef.current = true;
    setCountsAttempt(n => n + 1);
  }, []);

  return { filterCounts, countsStatus, retryCounts };
}
