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

- **Give before asking.** Free users can download the first 10 accounts in any format and mark up to 10 unfollows per day in the cleanup queue (5 for young accounts); `ProSheet` opens from five entry points (`header`, `export`, `ads`, `quota`, `expired`), reordering `ProBenefitRows` so the reason you opened it leads and showing the real account count on export.
- **One payment, written plainly.** Two one-time passes (30 days / 1 year, 1 year preselected), no auto-renewal. Amounts come from the country price table, never typed into a layout. No timers, scarcity, struck-through prices or hidden close.
- **The only privacy claim.** The Instagram export and local cleanup marks stay in the browser and the payment page never sees them. Say nothing broader: ads, analytics and payments exist and are disclosed.
- **Every failure has a next step.** Wrong key: re-enter. Network: retry. Three browsers used or key revoked: email support. After paying, a person is never left on a silent screen.
- **Phone first.** All of it is a bottom sheet below 640px, ≥44px touch targets (48px+ primary), `rounded-2xl` buttons.

## Cleanup Queue and Daily Quota (v1.9 — shipped)

The cleanup flow layers non-destructive local progress onto `/results` without altering the eleven relationship badges or filter counts. One family, one set of parts (`src/components/cleanup/cleanup-ui.tsx`, `cleanup-copy.ts`): every surface uses them, none restyles them.

- **Shell.** `CleanupCard` is the `/results` card the filter card and the account list already use (`bg-card`, 1px `border`, `rounded-4xl`, `p-5 md:p-6`). The return question is an `ExportSheet`, like every other sheet in the product; no drawn grabber (the sheet is not draggable). Sheet titles use the family's `font-display text-xl leading-7 font-extrabold`.
- **Controls are `Button`.** Primary `size="lg"` (48px), outline answers at default size (44px), quiet answers `variant="ghost" size="sm"` with an icon. No hand-rolled link-styled buttons, no underlined text buttons. The **Open in Instagram** `<a>` takes `buttonVariants({ size: 'lg' })`.
- **Handles.** `Handle` prints `@name` in `<bdi translate="no" dir="ltr">`, so the `@` stays left of the name inside Arabic. Inside a translated sentence the key carries `<handle>@{{username}}</handle>` and `HandleText` renders it (built on `renderInlineTag`, no invisible-separator tricks).
- **Marks.** `MarkChip`: neutral chip (`bg-muted`, `border`, `rounded-lg`, `text-xs` semibold) with an icon and the word. A mark is the reader's note, not a fact from the export, so it never borrows a relationship badge colour. Icons: Unfollowed `UserMinus`, Removed follower `UserX`, Followed `UserPlus`, Blocked `Ban`, Keep `UserCheck`, Account gone `Ghost`, Later `Clock`.
- **Notices.** `CleanupNotice` is the system `Alert` with `role="note"` and an optional 44px dismiss. In the queue the platform notices sit **above** **Open in Instagram**, where they are needed.

### What the reader can record

Answers depend on the relationship (`instagramActionsFor` in `src/lib/cleanup/actions.ts`): **Unfollowed** if you follow them, **Removed follower** if they follow you, **Followed** if you don't follow them; **Blocked**, **Keep**, **Later** and **Account gone** for anyone. With one Instagram action it is the filled primary; with two they are equal outlines. Only **Unfollowed** spends the daily pace.

### The gate comes before the action, never after it

What a reader already did in Instagram is always recorded. The daily pace gates **opening the next profile** in the queue:

- Free at `10 of 10` (`5` for young accounts): the queue card becomes `FreeQuotaReachedCard` (**Continue today** → `ProSheet` with `source="quota"`, **Come back tomorrow**). **Open queue** from "Done for today" does not lift it.
- Pro at the recommended pace (`40`, or `20`): the queue card becomes `PaceGateCard` once a day (**Stop for today** primary, **Continue anyway** outline). There is no pace dialog after a mark.
- The return sheet still records **Unfollowed** past the cap and says so: "Your marks still save; the queue continues tomorrow or with Pro."

### Surfaces

- **`CleanupQueueCard`** — compact entry (`37 of 218`, full `DailyQuotaBar`, **Start one by one**); active card: heading + position, notices, a polite live status with the last mark and **Undo**, the account (avatar, `Handle`, the list's own _Not following back_ chip, "Following since …"), **Open in Instagram**, three outline answers (**Unfollowed**, **Keep**, **Later**), two quiet ones (**Blocked**, **Account gone**), then the inline `DailyQuotaBar` and the disclosure. After an answer focus moves to the next account, so a double tap cannot mark it. States: `FreeQuotaReachedCard`, `PaceGateCard`, `StoppedForTodayCard`, `AllCompleteCard` (`CleanupQueueStates.tsx`).
- **`DailyQuotaBar`** — always both numbers (`4 of 40 today`), the free part, and a hatched segment in `pro-fg` for what Pro opens, with the Pro sparkle beside "30 more unlock with Pro". `variant="full"` adds the "recommended daily pace, not an Instagram limit" line and the young-account notice; `variant="inline"` is the working view inside the active card. Pro reads "No daily cap with Pro".
- **`CleanupReturnSheet`** — "What did you do with @handle?", opens with focus on the sheet (not on an answer), pace caption only when **Unfollowed** is possible.
- **`CleanupListBar`** — one toggle, one label: **Show marked (N)**, `aria-pressed="true"` when marked rows are in the list. The label never flips with the state. Breakdown of non-zero marks beside it.
- **Marked `AccountItem` rows** — `MarkChip` plus a ghost **Undo** (`aria-label` "Undo @handle"), both siblings of the profile `<a>`.
- **Local-only honesty.** Marks live in `safeunfollow-marks-v1`, survive a new export, are removed by **Clear Data**, never enter Zustand; telemetry carries per-state counts only, never usernames. Copy always states that **SafeUnfollow.app** never unfollows for you.

## Upcoming Pro concepts (not in `src/` yet)

`ProSuggestions` ("Who to unfollow first" suggestions and smart lists) is the remaining v1.8+ concept not implemented in `src/` yet; its card under `design-system/components/ProSuggestions/` remains a reference concept.

## Sync status & retired primitives

Synced with `src/styles.css` and `src/` at v1.9 (`2026-12-12`). Tailwind v4 `@theme inline` in `src/styles.css` is the sole token source (`tailwind.config.js` was removed). Six unused shadcn primitives (`Accordion`, `AlertDialog`, `Badge`, `DropdownMenu`, `Separator`, `Tabs`) and superseded export screens (`PaywallModal`, `CheckoutHandoff`, `SearchBar`) were retired from `src/`; their legacy preview cards in `design-system/components/` are archival only.

**Deprecated, removed from this system:** the Rescue Plan affiliate card (`RescueToolCard`). It is an old mechanism that is not shown anywhere in the product (`RESCUE_PLAN_BANNER_ENABLED = false`); do not design with it.
