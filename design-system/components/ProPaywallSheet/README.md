**Shipped in v1.8 as `ProSheet`** (`src/components/pro/ProSheet.tsx`, drawn by `ProSheetMount` in Layout). The concept below is kept as its reference; where they differ, `src/` and the titles in `src/locales/en/common.json` (`pro.sheet.title.*`) decide. The quota and locked-hint ways in arrive with v1.9 (`source="quota"`).

The one Pro screen, and the only place a price, a pass or a term is chosen. Every surface that sells Pro opens this sheet and draws no picker of its own (ExportDialog's receipt included). Its ways in; **only the title and subtitle change**:

| Call site (`source`)                                                                                   | Title                                             |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| Header Pro chip (`header`)                                                                             | "Full export, ad-free"                            |
| ExportDialog: "Get the full export with Pro" (`export`)                                                | "Full export"                                     |
| ExportDialog receipt: "Get the full export with Pro" after a capped free save (`export`, `after_save`) | "Full export"                                     |
| The "Remove ads" link (`ads`)                                                                          | "Ad-free"                                         |
| A pass that ended (`expired`)                                                                          | "Your Pro pass has ended"                         |
| Locked hints, end of the daily quota (v1.9 concepts)                                                   | "All 143 hints" / "Finish your cleanup in a week" |

Layout, top to bottom: title (20px bold), four ticked benefits, PassPicker (1 year preselected), "Pay <price>" (48px, 16px bold, soft `primary` shadow), the terms line, the refund line and "Already purchased? Enter your key". Built on ExportSheet, so it is a bottom sheet below 640px and must fit 375px wide without scrolling.

Rules from the plan, kept: the close button is always visible (unlike today's paywall); the quota variant always offers a free way out, "Come back tomorrow"; it never opens on its own after a free download (v1.8 design §5.2), only on a tap; no timers, "N left" or struck-through prices; nothing derived from the person's export (account count, list length) goes to the payment provider.

Copy to settle before build. (1) The plan's own sketch says "Без рекламы" but task 08 says to promise only "Ad scripts and Google Analytics are not loaded", never "no trackers" (Umami stays). The benefit line uses the precise wording; the title "No ads" is the plan's and `monetization-claims.test.ts` may reject it, so ask velum-cdpo. (2) The terms line follows the planned ToS: one payment for the stated term, no auto-renewal, 14-day refund for the new passes. Sales copy needs a native reader in id, pt, ar and de.

An automatic open over the free receipt was drafted in this revision and dropped on 2026-12-14 (operator and lumen-cro): it would have covered the receipt's path to the downloaded report, and made E01's button effect unreadable. The receipt's button is counted apart instead: `paywall_view`, `paywall_dismiss` and `checkout_start` carry `after_save: true` for it and nothing for any other way in (`ProSheet`, `afterSave` prop; cleared by velum-cdpo). Its `export` subtitle, "Your free report has every count but lists only the first 10 accounts.", names the report even when the sample was a CSV or JSON; say "file" there when the copy is next touched.

Static rendition: no behaviour.
