import type { ReadyMadeCounts } from '@/lib/results/ready-made';
import { useEffect, useState } from 'react';

/** A slow engine answers within its own long deadline; the page does not wait that long. */
const READY_MADE_WAIT_MS = 1000;

/**
 * Sizes of the ready-made lists of one file. `null` is "not known": not asked, still computing,
 * or failed. It is never an empty map, which means the export has none of them to offer.
 *
 * `pending`: a page that opened now would gain a row of buttons in a moment, and move.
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
}): { counts: ReadyMadeCounts | null; pending: boolean } {
  // Kept with the question it answers, so one file's sizes are never read under another.
  const [stored, setStored] = useState<{ key: string; counts: ReadyMadeCounts | null } | null>(
    null
  );
  const [waited, setWaited] = useState<string | null>(null);
  const key = `${fileHash}#${now}`;
  const expected = fileHash !== null && now !== null;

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

  useEffect(() => {
    if (!expected) return;
    const timer = setTimeout(() => setWaited(key), READY_MADE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [expected, key]);

  const answered = stored?.key === key;
  return {
    counts: answered ? stored.counts : null,
    pending: expected && !answered && waited !== key,
  };
}
