/** Whether the reader hid the explanations in the filter sheet. Shown unless they did. */
const HIDDEN_KEY = 'filter-hints-hidden';

/** The remembered choice stays on this device and is never sent; only a press is an event. */
export function rememberFilterHints(visible: boolean): void {
  try {
    if (visible) localStorage.removeItem(HIDDEN_KEY);
    else localStorage.setItem(HIDDEN_KEY, '1');
  } catch {
    // Storage refused: the choice holds until the sheet closes.
  }
}

export function areFilterHintsHidden(): boolean {
  try {
    return localStorage.getItem(HIDDEN_KEY) !== null;
  } catch {
    return false;
  }
}
