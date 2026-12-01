/**
 * The header ProChip's "twice round when results open" plays once per tab session
 * (operator, 2026-11-30): it used to replay on every mount of the results view, so a
 * Back, a language switch or a return from /upload lit the chip again with no tap on it.
 * A flag in sessionStorage, no data; a browser that refuses storage gets no intro.
 */
const KEY = 'su-pro-intro';

export function claimProIntro(): boolean {
  try {
    if (sessionStorage.getItem(KEY) !== null) return false;
    sessionStorage.setItem(KEY, '1');
    return true;
  } catch {
    return false;
  }
}
