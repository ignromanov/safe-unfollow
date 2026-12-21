/** When the reader told us they had asked Instagram for the file: ms since epoch, as a string. */
export const REQUESTED_AT_KEY = 'su-export-requested-at';

/** This tab has an unanswered "Did you request the file?". Session storage outlives a tab iOS discards. */
export const ASKED_KEY = 'su-export-asked';

/** Instagram keeps a finished export for four days. */
export const REQUEST_TTL_MS = 4 * 24 * 60 * 60 * 1000;

/**
 * On `<html>` while a request stands. Set before the first paint by `su-export-flag` in
 * index.html, a copy of `hasRequest()`, and kept in step by `useExportRequest`. The prerendered
 * /upload cannot read storage, so CSS reads this mark to show the right panel from the first frame.
 */
export const REQUESTED_CLASS = 'su-export-requested';

// Every function below swallows a storage error: with storage refused the page works as before,
// it only cannot greet a returner.

export function rememberRequest(now = Date.now()): void {
  try {
    localStorage.setItem(REQUESTED_AT_KEY, String(now));
  } catch {
    // Storage refused: the block still shows until the page is left.
  }
}

/** Deletes the record when it is expired, broken, or from the future (the clock was set back). */
export function hasRequest(now = Date.now()): boolean {
  try {
    const raw = localStorage.getItem(REQUESTED_AT_KEY);
    if (raw === null) return false;
    const age = now - Number(raw);
    if (age >= 0 && age < REQUEST_TTL_MS) return true;
    localStorage.removeItem(REQUESTED_AT_KEY);
    return false;
  } catch {
    return false;
  }
}

/** Fired by `forgetRequest`: the page may be showing what was just erased. */
export const FORGOTTEN_EVENT = 'su-export-request-forgotten';

/** Removes the record and the open question: once the file is read, neither may come back. */
export function forgetRequest(): void {
  try {
    localStorage.removeItem(REQUESTED_AT_KEY);
    sessionStorage.removeItem(ASKED_KEY);
  } catch {
    // Storage refused: there was nothing to remove.
  }
  window.dispatchEvent(new Event(FORGOTTEN_EVENT));
}

export function setAsked(asked: boolean): void {
  try {
    if (asked) sessionStorage.setItem(ASKED_KEY, '1');
    else sessionStorage.removeItem(ASKED_KEY);
  } catch {
    // Storage refused: the question is lost only if the tab is discarded.
  }
}

export function wasAsked(): boolean {
  try {
    return sessionStorage.getItem(ASKED_KEY) !== null;
  } catch {
    return false;
  }
}
