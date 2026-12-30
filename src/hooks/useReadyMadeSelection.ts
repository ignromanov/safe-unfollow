import type { BadgeKey } from '@/core/types';
import { forgetReturn, peekReturn } from '@/lib/cleanup/open-list';
import { openListOf } from '@/lib/results/open-list';
import { readyMadeList, type ReadyMadeId } from '@/lib/results/ready-made';
import { useCallback, useEffect, useState } from 'react';

/**
 * Which ready-made list is open. It is a part of the list in `filters`, so the store keeps only
 * the parent: after a reload the whole parent is open. Coming back from its cleanup queue opens
 * the list itself.
 */
export function useReadyMadeSelection({
  fileHash,
  filters,
  setFilters: setStored,
}: {
  fileHash: string;
  filters: Set<BadgeKey>;
  /** `useResultsSelection`: runs the record only when the choice is taken. */
  setFilters: (next: Set<BadgeKey>, record?: () => void) => void;
}) {
  // One clock per file, so the sizes and the rows agree when midnight passes in between.
  const [file, setFile] = useState(() => ({ fileHash, now: Date.now() }));
  const [open, setOpen] = useState<ReadyMadeId | null>(() => peekReturn(fileHash));
  // Not in the initialiser: StrictMode runs that twice.
  useEffect(forgetReturn, []);
  if (file.fileHash !== fileHash) {
    setFile({ fileHash, now: Date.now() });
    setOpen(null);
  }

  /** Any choice of filters. It closes the ready-made list, also when its parent is chosen. */
  const setFilters = useCallback(
    (next: Set<BadgeKey>, record?: () => void) =>
      setStored(next, () => {
        record?.();
        setOpen(null);
      }),
    [setStored]
  );

  const openReadyMade = useCallback(
    (id: ReadyMadeId, record?: () => void) =>
      setStored(new Set([readyMadeList(id).parent]), () => {
        record?.();
        setOpen(id);
      }),
    [setStored]
  );

  // The store can also change without this page, by an address with a filter in it.
  const isOpen = open !== null && openListOf(filters) === readyMadeList(open).parent;
  return { selected: isOpen ? open : null, now: file.now, setFilters, openReadyMade };
}
