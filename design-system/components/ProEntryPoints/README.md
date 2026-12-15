**Partly shipped.** The header chip, the Export path and "Remove ads" are in `src/` since v1.8 (`ProHeaderButton`, `ExportDialog`, `RemoveAdsLink`); locked hints and the daily quota are v1.9 concepts. Numbers on screen (143 hints, 37 of 218) are illustrative.

Where a person meets Pro, in place. These are the lead surfaces; each opens ProPaywallSheet with its own title.

1. **Locked hints**: a skeleton strip with a pill "138 more — in Pro" (`05`). The grey bars are placeholders, never real names behind a blur.
2. **End of the daily quota**: "That is 10 of 10 for today", with "Continue today" and a free "Come back tomorrow" (`04`).
3. **Export**: the Export button has no caption. Inside the chooser the ExportScopeBar shows "10 of 1,284 in this list", a hatched rest and "1,274 more with Pro"; "Get the full export with Pro" opens the sheet, from the chooser or from a capped free save's receipt; the receipt's press is marked `after_save`.
4. **Remove ads**: a text link beside an ad slot (`06`, `08`).

Rules: never before the results and never over the analysis itself; the sheet never opens on its own, only on a tap or at the end of the quota (never after a free export, v1.8 design §5.2); locks stay tappable after the sheet was closed. Do not put names, dates or counts in attributes, titles or tooltips near an ad block (`05`).

Static rendition: no behaviour.
