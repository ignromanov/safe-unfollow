import { requestProSheet } from '@/lib/pro/pro-sheet-opener';

/**
 * Opens the sheet from the free export's receipt, on the reader's press (E01). Marked
 * `afterSave` so its views and checkouts can be told from the format dialog's button;
 * absent on every other way in, so the `source = export` series stays comparable.
 *
 * Its own module, not `pro-sheet-opener.ts`: that one is in the entry chunk (the
 * header opens Pro on every page), and only the export control needs this.
 */
export function openProSheetFromReceipt(rowCount: number): void {
  requestProSheet({ kind: 'sheet', source: 'export', rowCount, afterSave: true });
}
