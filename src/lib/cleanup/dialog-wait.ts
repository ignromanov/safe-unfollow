const OPEN_DIALOG = '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]';

/**
 * Runs `run` once no dialog is open — at once if none is. Used to bring back a panel after a
 * page load that may open its own (the post-checkout activation dialog), so the restored panel
 * comes after it instead of stacking under or over it at random. Returns the cancel.
 */
export function whenNoDialogOpen(run: () => void): () => void {
  if (typeof document === 'undefined') return () => {};
  const isOpen = (): boolean => document.querySelector(OPEN_DIALOG) !== null;
  if (!isOpen()) {
    run();
    return () => {};
  }
  const observer = new MutationObserver(() => {
    if (isOpen()) return;
    observer.disconnect();
    run();
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['data-state'],
  });
  return () => observer.disconnect();
}
