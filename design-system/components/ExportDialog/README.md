The format chooser and everything that follows a download, from `src/components/export/ExportDialog.tsx`. Every reader gets it from the Export button; what it hands over depends on the mode (`pro`, `free`, `small`).

**The rule this card exists for:** a free reader knows the file holds only the first rows **before** pressing Download, and sees the Pro paywall **after** the file is saved. The scope lives here, in the chooser, not in a caption under the Export button (see ExportTrigger).

States, one view at a time:

- **Choose a format — free, view above 30 rows** (`mode="free"`): title "Choose a format", then the **ExportScopeBar**: "10 of 1,284 in this list" with "Free" on the right, the bar (a `primary` free part, at least 5px wide, then a hatched `pro-fg` part), and a sparkle line "1,274 more with Pro". Under it the three format radios: **Report (HTML)** (preselected, "Recommended" chip, "Opens in a browser on your phone or computer. Print it to save a PDF."), **Spreadsheet (CSV)** ("Opens in Excel, Google Sheets and Numbers"), **JSON** ("For scripts and your own tools"), and "A blank date means we found no date for that account in your file." Buttons: "Download the first 10 free" (primary) and "Get the full export with Pro" (outline), which opens ProSheet with `source="export"`.
- **Choose a format — Pro** (`mode="pro"`): the same bar, full, "1,284 of 1,284 in this list" with "Pro"; no Pro line, one button "Download".
- **Choose a format — small view** (`mode="small"`, at most `PAYWALL_MIN_ROWS` = 30 rows): no bar and no Pro button; the description "<n> accounts will be exported" and one button "Download". The file is whole, so nothing may be pitched on it.
- **Report ceiling**: above 50,000 accounts and in Pro, a line under the radios: "The report lists up to 50,000 accounts. The CSV has all <n>." (`HTML_REPORT_MAX_ROWS`).
- **Building**: "Building your file", "Your export is built here, in this browser.", an 8px `primary` progress bar and "<done> of <total> accounts" in tabular figures, where total is the rows actually written (10 for a free sample). The scope bar gives way to the progress bar; radios and buttons stay, disabled. A hidden live region announces progress in 10% steps.
- **Saved — free sample**: the receipt. Green check, "Saved to your device", "<filename> — the first 10 of 1,284 accounts.", "Check your Downloads folder. On iPhone, look in Files › Downloads.", then the scope bar again ("10 of 1,284 in this list", hatched rest, "1,274 more with Pro"). Buttons: "Get the full export with Pro" (primary) and "Done" (outline). **No "Export again"**: it would only download the same ten rows. **ProSheet never opens by itself here** (v1.8 design §5.2); the primary button opens it, and its "Not now" returns to the receipt.
- **Saved — whole file** (Pro, or a small view): the same receipt without the bar: "<filename> — all <n> accounts.", then "Export again" (primary) and "Done" (outline).- **Failed**: "Export failed. Please try again." in `destructive-text` with an alert icon, above the chooser and its buttons.
- **Revoked key**: see RevokedLicenseNotice.

Rules:

- The price and the pass are chosen only in ProSheet. Neither this dialog nor its receipt shows an amount, a term or a PassPicker.
- The sheet never opens by itself. Every way in is a tap.
- The bar is `aria-hidden`; the line above it carries both numbers, so nothing depends on colour or on the hatch.
- Files are named `safeunfollow-<date>.<ext>`, with `-sample` before the extension for a free sample (`exportFilename`).
- The file is built in the browser and never uploaded; say so in the building state, not in marketing words.

In `src/`: `ExportDialog.tsx` (chooser, building, failed), `ExportReceipt.tsx` (`SavedScreen`, `ExportReceiptActions`), `ExportScopeBar.tsx`. The dialog never opens ProSheet itself: it calls `onSampleSaved`, and `ResultsExportControls` decides — `takeAfterSaveOffer()` (`src/lib/export/after-save-offer.ts`, in memory, so nothing is stored for the privacy policy to name; a reload offers once more), then `openProSheetAfterSave(rowCount)` after 700ms, cancelled if the receipt was closed first. A purchase made in the sheet unlocks the dialog in place and sends a sample's receipt back to the choice.

Telemetry: the receipt's "Get the full export with Pro" opens the sheet with `after_save: true` on `paywall_view`, `paywall_dismiss` and `checkout_start` (E01); every other way in sends no `after_save`, as every view did before, so `source = export` stays one comparable series. Never `false`, never in the checkout link or the processor's metadata.

Sign-off still owed: native readers for the new `export.scope` strings in ar, de, es, fr, id, ja, pt, ru, tr.

Known source defect, kept: the check icon is decorative and always paired with text.

Static rendition: no behaviour; progress is frozen at 41%, ProSheet is described, not drawn.
