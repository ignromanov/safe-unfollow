/**
 * Whether the Pro sheet may still open by itself after a capped free export.
 *
 * Once per page load, then only on a tap (design-system/components/ExportDialog).
 * Kept in memory on purpose, not in session storage: a stored flag would be one more
 * key the privacy policy has to name next to the Pro keys it lists, for a fact that is
 * worth nothing after a reload. A reload shows the offer once more; that is the cost.
 */
let offered = false;

/** True the first time it is asked in this page load, false ever after. */
export function takeAfterSaveOffer(): boolean {
  if (offered) return false;
  offered = true;
  return true;
}

/** Test seam: the next capped save may open the sheet again. */
export function resetAfterSaveOffer(): void {
  offered = false;
}
