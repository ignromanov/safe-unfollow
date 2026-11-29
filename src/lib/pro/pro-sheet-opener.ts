import type { ProSheetSource } from '@/lib/export/pro-plans';

/**
 * Opens the Pro sheet or the Pro status dialog from anywhere — the header, an ad
 * slot, the export control, the lapsed banner — across a tree with no path to
 * `ProSheetMount` in `Layout`. A store rather than a context, for the reason
 * `export-opener.ts` gives: the callers sit on both sides of the router outlet.
 *
 * One request waits when nothing is registered yet: a child's effects run before
 * its parent's, so a page that asks on mount would otherwise ask nobody.
 */
export type ProSheetRequest =
  { kind: 'sheet'; source: ProSheetSource; rowCount?: number } | { kind: 'status' };

let opener: ((request: ProSheetRequest) => void) | null = null;
let pending: ProSheetRequest | null = null;

/** Registers the one mount that draws the sheet; returns its unregister. */
export function registerProSheetOpener(open: (request: ProSheetRequest) => void): () => void {
  opener = open;
  if (pending !== null) {
    const request = pending;
    pending = null;
    open(request);
  }
  return () => {
    if (opener === open) opener = null;
  };
}

function request(next: ProSheetRequest): void {
  if (opener === null) pending = next;
  else opener(next);
}

/** Opens the Pro sheet. `rowCount` only on the export path. */
export function openProSheet(source: ProSheetSource, rowCount?: number): void {
  request(rowCount === undefined ? { kind: 'sheet', source } : { kind: 'sheet', source, rowCount });
}

/** Opens the status dialog a Pro owner meets instead of the sheet. */
export function openProStatus(): void {
  request({ kind: 'status' });
}

/** Test seam: forgets the opener and any waiting request. */
export function resetProSheetOpener(): void {
  opener = null;
  pending = null;
}
