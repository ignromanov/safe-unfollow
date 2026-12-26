import type { ReadyMadeCounts } from '@/lib/results/ready-made';
import { useEffect, useState } from 'react';

/**
 * Sizes of the ready-made lists of one file. `null` is "not known": not asked, still computing,
 * or failed. It is never an empty map, which means the export has none of them to offer.
 */
export function useReadyMadeCounts({
  fileHash,
  now,
  ask,
}: {
  fileHash: string | null;
  /** `null`: the page does not offer ready-made lists, so nothing is computed. */
  now: number | null;
  /** `null` until an engine can answer. */
  ask: ((now: number) => Promise<ReadyMadeCounts | null>) | null;
}): ReadyMadeCounts | null {
  // Kept with the question it answers, so one file's sizes are never read under another.
  const [stored, setStored] = useState<{ key: string; counts: ReadyMadeCounts | null } | null>(
    null
  );
  const key = `${fileHash}#${now}`;

  useEffect(() => {
    if (!fileHash || now === null || !ask) return;

    let cancelled = false;
    const answer = (counts: ReadyMadeCounts | null) => {
      if (!cancelled) setStored({ key, counts });
    };
    ask(now).then(answer, () => answer(null));

    return () => {
      cancelled = true;
    };
  }, [fileHash, now, ask, key]);

  return stored?.key === key ? stored.counts : null;
}
