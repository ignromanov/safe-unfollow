The Export button on `/results` and the line under it, from `src/components/export/ResultsExportControls.tsx`. It is the only entry to the whole export flow.

The label is "Export" with a 18px download icon: `primary` fill, 44px minimum height, 16px corners, bold. It is filled primary only because the click never bills: it opens the format chooser (ExportDialog), whose first button is a free file. If a click on it ever leads straight to payment, the button goes back to `outline` in the same change.

**No caption under the button**, free or Pro. It used to say "Free: the first 10 accounts, in any format" in a 176px column that wrapped to three lines and crowded "Showing <n> accounts" at 360px. That information now lives where the decision is made: the ExportScopeBar at the top of the chooser ("10 of 1,284 in this list · Free", hatched rest, "1,274 more with Pro"). Do not put a price or a row count back here.

States:

- **Default** (free or unlocked): the button alone.
- **Blocked** (the selection is not ready yet): stays focusable, `aria-disabled`, does nothing.
- **Failed** (the dialog's chunk did not load): "Export failed. Please try again." in `destructive-text`, `role="alert"`, under the button.

Building progress and the saved receipt belong to ExportDialog, not to the trigger. Do not label the button "Buy" or "Upgrade".

Static rendition: no behaviour. The free sample size (10 rows) is `FREE_EXPORT_ROWS` and the 30-row line is `PAYWALL_MIN_ROWS`, both in `src/lib/export/free-tier.ts`.
