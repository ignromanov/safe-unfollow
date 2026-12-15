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
  | {
      kind: 'sheet';
      source: ProSheetSource;
      rowCount?: number;
      dailyLimit?: number;
      afterSave?: true;
    }
  | { kind: 'status' };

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

/** Opens the Pro sheet. `rowCount` on the export path; `dailyLimit` on the quota path. */
export function openProSheet(source: ProSheetSource, rowCount?: number, dailyLimit?: number): void {
  const next: ProSheetRequest = { kind: 'sheet', source };
  if (rowCount !== undefined) next.rowCount = rowCount;
  if (dailyLimit !== undefined) next.dailyLimit = dailyLimit;
  request(next);
}

/**
 * Opens the sheet from the free export's receipt, on the reader's press (E01). Marked
 * `afterSave` so its views and checkouts can be told from the format dialog's button;
 * absent on every other way in, so the `source = export` series stays comparable.
 */
export function openProSheetFromReceipt(rowCount: number): void {
  request({ kind: 'sheet', source: 'export', rowCount, afterSave: true });
}

/** Opens the status dialog a Pro owner meets instead of the sheet. */
export function openProStatus(): void {
  request({ kind: 'status' });
}

const failureListeners = new Set<(request: ProSheetRequest) => void>();

/**
 * Hears that a request's chunk did not load, so the caller that asked can say so in
 * its own place (the export control's error line). Returns the unsubscribe.
 */
export function onProSheetFailed(listener: (request: ProSheetRequest) => void): () => void {
  failureListeners.add(listener);
  return () => {
    failureListeners.delete(listener);
  };
}

/** Called by `ProSheetMount` when the Pro chunk failed and no reload is coming. */
export function reportProSheetFailed(request: ProSheetRequest): void {
  failureListeners.forEach(listener => listener(request));
}

/** Test seam: forgets the opener, any waiting request and every failure listener. */
export function resetProSheetOpener(): void {
  opener = null;
  pending = null;
  failureListeners.clear();
}
