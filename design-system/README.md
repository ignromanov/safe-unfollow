Privacy-first Instagram unfollow tracker. The export is analysed in the browser; the interface is clean, light and fast, with one indigo-to-pink gradient as its only loud gesture.

## Content fundamentals

- Always write the domain in full: **SafeUnfollow.app**. Never bare "SafeUnfollow": a Chrome extension of that name automates unfollowing, and `safeunfollow.com` is a lookalike.
- Address the reader as "you", plain and direct, sentence case. No emoji as decoration.
- Say what is true: "Free analysis", "No login", "No password", "Runs in your browser", "Your export never leaves your device", "JSON & HTML ZIP".
- Never write: "Free forever", "Works offline", "JSON only", "Zero ban risk", "No servers", "No tracking", "No ads". Ads, analytics and payments exist and are disclosed; only the export stays local.
- Demo screens show only synthetic usernames (`@mattcoffee_co`, `@emilyski.ig`, `@build.jason23`, `@julia_fitness`).
- Ten languages including Arabic (RTL). Leave room for 30% longer strings.

## Visual foundations

- **Surfaces.** Page is `background`, panels are `card` with a 1px `border` and `radius-lg`. Hover and selected rows use `accent`. Quiet fills use `muted`. Dark theme is the same tokens under `data-theme="dark"`.
- **Brand colour.** Use `primary` for fills (buttons, the active stat card) with `primary-foreground` text. Use `primary-strong` for any brand-coloured text or icon. Never put `primary` text on `background`.
- **Gradient.** `linear-gradient(135deg, brand-start, brand-mid, brand-end)` for the logo icon, one gradient headline word per page (`display` face, clipped to text) and hero accents. Nothing else gets a gradient; no gradient buttons.
- **Status.** Not following back: `badge-negative-fg` on `badge-negative-bg` (and `rose-500` on the StatCard), always with the word. Following: `badge-info-*`. Confirmations and privacy shields use `success`. Destructive button fills use `destructive` with `destructive-foreground`; error text on `background`/`card` uses `destructive-text` (7.0:1 on dark). Pro accents use `pro-fg` on `pro-bg`; loading waves use `skeleton` and `skeleton-highlight`. In account rows each of the eleven relationship badges is a chip coloured by its own `rel-<badge>-fg`, `-bg` and `-border` tokens, always carrying the badge name. Never signal status by colour alone.
- **Type.** Headlines in `display-hero`, `display-section`, `display-card` (Plus Jakarta Sans Variable 700/800, tracking -0.04em, line-height 1.25; tracking 0 in RTL). Everything else in `body`, `body-medium`, `caption` (Inter Variable). Wordmark: "SafeUnfollow" in `foreground`, ".app" in `primary-strong`.
- **Shape.** Cards `radius-lg`, buttons and inputs `radius-md`, chips `radius-sm`, dialogs `radius-xl`. The logo squircle is `radius-logo` (`rx 112`) on a 512 box.
- **Space.** Multiples of 4px. Cards pad `space-4` on mobile, `space-6` on desktop. Mobile first: the upload and results flows are designed at 390px wide.
- **Shadows and motion.** Shadows are light and only on hover or overlays. Ambient motion is limited to the Hero live dot (`animate-ping`), the Footer heart (`animate-pulse`), and the available Pro header chip's single 30s idle rim pass (`su-run-idle`, plus its one-shot `/results` intro via `data-pro-intro`). Respect `prefers-reduced-motion`; on touch devices drop hover scale, lift and shadow.
- **Focus.** A 3px `ring` outline (`ring-ring/80`) on every interactive element; keep a visible focus state on dark.

## Iconography

Lucide, stroke icons, via shadcn/ui (new-york style, Radix primitives). Icons inherit text colour. The product mark is the shield-check in `assets/Logos`; never redraw it.

## Logos

`logo-v3.svg` (squircle, headers, decks), `logo-v3-avatar.svg` (full bleed, for circular crops), `logo-text.svg` (horizontal lockup, light backgrounds), `logo-text-dark.svg` (dark backgrounds). On video end-cards use the lockup, not the icon alone.

## Export and Pro (v1.8 — shipped, extended in v1.9)

The paid flow is one `bg-card` sheet family (`ExportSheet`): `ProHeaderButton` / `ResultsExportControls` / `RemoveAdsLink` / `CleanupQueueCard` (quota gate) / `ProLapsedBanner` → `ProSheet` (30-day or 1-year one-time pass via `ProPassPicker`, with the 1-year pass preselected, three active rows in `ProBenefitRows` — export, cleanup queue, ad-free — and three folded upcoming rows in `ProSoonList`, plus inline `ProCheckoutOpening` handoff) → payment page → `LicenseDialog` (key from redirect or manual entry, checking and activated states) → `ExportDialog` (HTML report, CSV, JSON — first 10 accounts free, full list with Pro) → `ProStatusDialog` ("Your Pro") / `ProLapsedBanner`. `RevokedLicenseNotice` and the "All 3 browsers are in use" state are the two dead ends, and both end in support email, not a second purchase.

The export path for a free reader, as revised (cards: ExportTrigger, ExportDialog, ExportScopeBar; not in `src/` yet):

1. **Export** — the button alone, no caption under it.
2. **Choose a format** — the ExportScopeBar first ("10 of 1,284 in the file · Free", a `primary` free part with a 5px floor, a hatched `pro-fg` rest, "1,274 more with Pro"), then the three formats, then "Download the first 10 free" and "Get the full export with Pro".
3. **Saved** — a receipt that repeats the scope bar, with "Get the full export with Pro" as the primary action and no "Export again".
4. **ProSheet** (`source="export"`) opens over the receipt by itself, once per browser session. "Not now" returns to the receipt.

- **Give before asking.** Free users can download the first 10 accounts in any format and mark up to 10 unfollows per day in the cleanup queue (5 for young accounts); `ProSheet` opens from five entry points (`header`, `export`, `ads`, `quota`, `expired`), reordering `ProBenefitRows` so the reason you opened it leads and showing the real account count on export.
- **Give before asking, and say how much.** Free users can download the first 10 accounts in any format, and the chooser says so with both numbers before the press. Views of 30 rows or fewer (`PAYWALL_MIN_ROWS`) are handed over whole, with no bar and no pitch.
- **One place sells.** Price, pass and term appear only in ProSheet. The chooser and the receipt name Pro and open the sheet; they never draw a PassPicker or an amount.
- **One bar for "free versus Pro".** The export scope bar and the cleanup `DailyQuotaBar` (v1.9) share their anatomy: both numbers in words, an 8px track, a hatched `pro-fg` segment for what Pro opens, and a sparkle line. Do not invent a third.
- **One payment, written plainly.** Two one-time passes (30 days / 1 year, 1 year preselected), no auto-renewal. Amounts come from the country price table, never typed into a layout. No timers, scarcity, struck-through prices or hidden close.
- **The only privacy claim.** The Instagram export and local cleanup marks stay in the browser and the payment page never sees them. Say nothing broader: ads, analytics and payments exist and are disclosed.
- **Every failure has a next step.** Wrong key: re-enter. Network: retry. Three browsers used or key revoked: email support. After paying, a person is never left on a silent screen.
- **Phone first.** All of it is a bottom sheet below 640px, ≥44px touch targets (48px+ primary), `rounded-2xl` buttons.

## Cleanup Queue and Daily Quota (v1.9 — shipped)

The cleanup flow layers non-destructive local progress onto `/results` without altering the eleven relationship badges or filter counts. One family, one set of parts (`src/components/cleanup/cleanup-ui.tsx`, `cleanup-copy.ts`, `MarkedControls.tsx`, colours in `src/constants/mark-styles.ts`): every surface uses them, none restyles them.

- **Place.** The queue is its own page, `/cleanup` (every language, `noindex` like `/results`; the header's Results control stays lit). On `/results` the way in is `CleanupInvite`: in the desktop sidebar **under the filter card**, under the account list in the single column (one component, placed twice, `hidden lg:block` / `lg:hidden`). It says what the queue is, then two lines — "37 of 218 reviewed" and "4 of 40 today · 6 free left" (never one wrapped run of `·`) — the list-question switch, and **Open the queue** / **Continue the queue**. The page: **Back to results**, the H1, one line of how it works, then the active queue card without its own heading or Collapse.
- **Shell.** `CleanupCard` is the `/results` card the filter card and the account list already use (`bg-card`, 1px `border`, `rounded-4xl`, `p-5 md:p-6`). The return question is an `ExportSheet`; sheet titles use the family's `font-display text-xl leading-7 font-extrabold`.
- **Handles.** `Handle` prints `@name` in `<bdi translate="no" dir="ltr">`; inside a translated sentence the key carries `<handle>@{{username}}</handle>` and `HandleText` renders it.
- **Notices.** `CleanupNotice` is the system `Alert` with `role="note"`; in the queue the platform notices sit above **Open in Instagram**.

### Marks have colours

Each mark has one colour (`MARK_STYLES`, restated as the `mark-<state>-fg/-icon/-bg/-border/-button-bg/-button-border` tokens and kept in step by `docs/mark-tokens-sync.test.ts`), used on the button that sets it, on the chip it leaves in the list and on its filter chip, so the three read as one thing. Marks keep their own shape — round, sentence case, icon + word — so they never pass for one of the eleven relationship badges. Contrast is recomputed from the file by `a11y/mark-chip-contrast.test.ts` (label ≥ 4.5:1 over its tint, icon ≥ 3:1 on `--card`, both themes).

| Mark             | Colour                      | Icon        |
| ---------------- | --------------------------- | ----------- |
| Unfollowed       | rose                        | `UserMinus` |
| Removed follower | orange                      | `UserX`     |
| Followed         | blue                        | `UserPlus`  |
| Blocked          | solid `foreground`          | `Ban`       |
| Keep             | green                       | `UserCheck` |
| Account gone     | `card` with a dashed border | `Ghost`     |
| Later            | no mark, neutral            | `Clock`     |

`AnswerButton` is the one answer control: `outline` geometry, the mark's tint and border, the label in `foreground`, the icon in the mark colour.

### What the reader can record, and the daily limit

Answers follow the relationship (`instagramActionsFor`): **Unfollowed** if you follow them, **Removed follower** if they follow you, **Followed** if you don't follow them; **Blocked**, **Keep**, **Later**, **Account gone** for anyone. The four Instagram actions — unfollowed, removed, followed, blocked — spend one shared daily limit, from the queue and from the list alike (`QUOTA_ACTIONS`); Keep, Gone and Later spend nothing.

- **Queue at the free limit:** `FreeQuotaReachedCard` replaces the next profile (**Continue today** → `ProSheet` `source="quota"`, **Come back tomorrow**). Pro at the recommended pace: `PaceGateCard` once a day.
- **Pro opens over the panel that asked, never instead of it.** The return question and the format dialog stay open under the Pro sheet; closing Pro lands the reader back on them (`ExportSheet` returns focus to what opened it). The checkout is a full-page round trip, so the open return question is kept for the tab (`su-cleanup-return-resume`, session storage) and asked again after any dialog the return opens (the activation dialog) has closed.
- **Return sheet at the free limit:** the Instagram-action answers are locked — dimmed, `pro-outline` with the Pro light running twice (`pro-run-twice`), the ProMark beside the label, `aria-label` "… — unlocks with Pro". A press opens Pro and saves nothing. A **Continue today** primary sits above them; Keep, Later and Account gone still answer.

### Surfaces

- **`CleanupQueueCard`** — compact entry (`37 of 218`, full `DailyQuotaBar`, **Start one by one**); active card: heading + position, notices, a polite live status with the last mark (`MarkChip`) and **Undo**, the account (avatar, `Handle`, the list's _Not following back_ chip, "Following since …"), **Open in Instagram**, three coloured answers (**Unfollowed**, **Keep**, **Later**), two more (**Blocked**, **Account gone**), the inline `DailyQuotaBar`, the disclosure. After an answer focus moves to the next account.
- **`DailyQuotaBar`** — both numbers (`4 of 40 today`), the free part, a hatched `pro-fg` segment for what Pro opens with the Pro sparkle. `full` adds the "recommended daily pace, not an Instagram limit" line (it names the four actions that count) and the young-account notice; `inline` is the working view.
- **`CleanupReturnSheet`** — "What did you do with @handle?", focus on the sheet when it opens, the limit caption, coloured answers, the disclosure. **An account that already carries a mark gets another question:** "Anything new with @handle?", a **Marked now:** line with its `MarkChip`, the other answers (the current one is not offered again) and **Nothing changed** (closes, saves nothing) in Later's place. After a profile opened from the list one quiet ghost link closes the sheet: **Don't ask again today** (BellOff, `text-xs`) — a pause until local midnight, no other duration; the queue always asks.
- **Marked rows** — `MarkChip` is the first chip of the badge row, inside the profile link; an icon-only ghost **Undo** (44px, `aria-label` "Undo @handle") is the row's sibling at the end. One line, no extra height. A row just marked into a hidden state stays for 1.6 s at 40% opacity, then leaves.
- **The list header stays two things.** Above the card: what the list is ("Showing 897 of 3,000 — Not following back") and **Export**. The card's own header row (`min-h-14 py-3`, 56px) carries one control after "Accounts (897)": the **19 marked** pill (`MarkedListControls`; 32px to the eye, a `::after` strip widens the press area to 44px; Eye/EyeOff, pressed while marked rows are in the list, the count flashing `su-flash` when it changes; accessible name "19 marked — show them in the list", never flipping). No pause pill: a lone **Paused** in a list header did not say what it belonged to.
- **The list-question switch** lives in `CleanupInvite`: "Ask what I did after opening a profile from the list", a `role="switch"` (40×24, `primary` on / `muted-foreground` 60% off, white thumb, 44px press area), with **Off until tomorrow** under the label while off. It sets and clears the same pause as the sheet's link.
- **Showing marked rows** is in two places, each reported with `cleanup_marked_toggle { surface, state, shown }` so we learn which is used: that header pill (`header`) and **Your marks** in the filter sheet (`filters`), one chip per mark with rows, pressed when shown.
- **Local-only honesty.** Marks live in `safeunfollow-marks-v1`; day flags in `localStorage` (`su-cleanup-stopped-day`, `su-cleanup-above-pace-day`, `su-cleanup-ask-paused` — each a local date, so every pause ends at midnight), all removed by **Clear Data** and disclosed in the privacy policy. Telemetry carries counts, the surface and the state, never usernames.

## Upcoming Pro concepts (not in `src/` yet)

`ProSuggestions` ("Who to unfollow first" suggestions and smart lists) is the remaining v1.8+ concept not implemented in `src/` yet; its card under `design-system/components/ProSuggestions/` remains a reference concept.

## Sync status & retired primitives

Synced with `src/styles.css` and `src/` at v1.9 (`2026-12-14`; the three cleanup previews are generated from the current components). Tailwind v4 `@theme inline` in `src/styles.css` is the sole token source (`tailwind.config.js` was removed). Six unused shadcn primitives (`Accordion`, `AlertDialog`, `Badge`, `DropdownMenu`, `Separator`, `Tabs`) and superseded export screens (`PaywallModal`, `CheckoutHandoff`, `SearchBar`) were retired from `src/`; their legacy preview cards in `design-system/components/` are archival only.

**Ahead of `src/`:** ExportTrigger, ExportDialog and ExportScopeBar describe the export-scope revision of 2026-12-14 (no caption under Export, the scope bar in the chooser and on the receipt, ProSheet once after a capped free save). Until it is built, `ResultsExportControls.tsx` and `ExportDialog.tsx` still show the caption and the three-button receipt.

**Deprecated, removed from this system:** the Rescue Plan affiliate card (`RescueToolCard`). It is an old mechanism that is not shown anywhere in the product (`RESCUE_PLAN_BANNER_ENABLED = false`); do not design with it.
