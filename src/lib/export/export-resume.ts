/**
 * The export modal a reader asked for, kept across the reload that a failed chunk causes.
 *
 * The export modals are lazy chunks, and on iOS their import can fail mid-session while the
 * chunk is live (22 `error_boundary` events, 2026-10-30 → 11-16). stale-chunk-recovery answers
 * with one reload, which works — but the reloaded page knew nothing of the click, so the reader
 * had to find the button again, and the free sample they had already saved could be built a
 * second time if they did.
 *
 * Written when a modal is asked for, erased once it has mounted. Whatever survives a reload is
 * therefore exactly a modal that was asked for and never drawn. `sessionStorage`, because the
 * reload keeps the tab and nothing else should: another tab, or tomorrow, is a different visit.
 */
const STORE_KEY = 'export-resume';

/**
 * `format`: the format dialog every reader meets first (v1.8 · 11). `pro`: the Pro sheet
 * asked for from it. Nothing is built before a format is chosen, so neither carries a file:
 * `rowCount` is there because the reloaded page's filter may not have answered yet, and
 * `paywall_view` must still count the list the reader was looking at.
 *
 * `wholeFile`: the reader switched the dialog to "Export everyone", so the reopened one holds
 * the whole file too.
 */
export type ExportResume = { fileHash: string; wholeFile?: true } & (
  { modal: 'format' } | { modal: 'pro'; rowCount: number }
);

export function rememberExportModal(resume: ExportResume): void {
  try {
    sessionStorage.setItem(STORE_KEY, JSON.stringify(resume));
  } catch {
    // Storage refused: the reload still happens, the reader just clicks again.
  }
}

/** Whether a modal asked for has not been drawn yet. */
export function hasExportResume(): boolean {
  try {
    return sessionStorage.getItem(STORE_KEY) !== null;
  } catch {
    return false;
  }
}

export function forgetExportModal(): void {
  try {
    sessionStorage.removeItem(STORE_KEY);
  } catch {
    // Nothing was stored if storage refuses, so there is nothing to forget.
  }
}

function parse(raw: string): ExportResume | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const { modal, fileHash, rowCount, wholeFile } = value as Record<string, unknown>;
  if (typeof fileHash !== 'string') return null;
  const base: { fileHash: string; wholeFile?: true } = { fileHash };
  if (wholeFile === true) base.wholeFile = true;
  if (modal === 'format') return { modal, ...base };
  if (modal === 'pro' && typeof rowCount === 'number') return { modal, rowCount, ...base };
  // Includes the shapes written before v1.8 · 11 ('export', 'paywall'), read once after a
  // deploy-time reload: reopening nothing costs one click; guessing could open the wrong modal.
  return null;
}

/**
 * The modal to reopen for this file, consumed on read. Another file's intent is left in place
 * rather than consumed: the results page can mount before it knows which file it shows.
 */
export function takeExportResume(fileHash: string): ExportResume | null {
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(STORE_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;

  const resume = parse(raw);
  if (resume?.fileHash !== fileHash) return null;
  forgetExportModal();
  return resume;
}
