**Shipped in v1.9** (`src/components/cleanup/CleanupQueueCard.tsx`, states in `CleanupQueueStates.tsx`, shared parts in `cleanup-ui.tsx`). Numbers on screen (`37 of 218`, `4 of 40`) are illustrative, and all handles are synthetic.

The one-by-one cleanup mode on `/results` (not rendered on `/sample`), ordered oldest-follow-first across `notFollowingBack`. Card shell: `CleanupCard`, the same `rounded-4xl` / `p-5 md:p-6` card as the filter card and account list beside it.

- **Compact entry (default).** **Cleanup queue** heading, `37 of 218`, the full `DailyQuotaBar` (numbers, bar, "30 more unlock with Pro", pace disclaimer, young-account notice), **Start one by one** (`Button size="lg"`).
- **Active card, top to bottom.** Heading + `38 of 218` and a ghost **Collapse**; platform notices (`CleanupNotice`, before the link they are about); a polite live status with the last mark (`@mattcoffee_co` + `MarkChip`) and a ghost **Undo** (`aria-label` "Undo @mattcoffee_co"); the account: avatar, `Handle` (`@build.jason23`, `bdi translate="no" dir="ltr"`), the list's own **Not following back** chip, "Following since Mar 6, 2021"; **Open in Instagram** (`<a>` with `buttonVariants({ size: 'lg' })`); three outline answers **Unfollowed**, **Keep**, **Later**; two ghost answers **Blocked**, **Account gone**; a divider, the inline `DailyQuotaBar` and the disclosure. After an answer focus moves to the next account.
- **Gates (before the next profile, never after a mark).** `FreeQuotaReachedCard` at the free cap, `PaceGateCard` for Pro at the recommended pace (once a day). See `DailyQuota/`.
- **Done for today / All reviewed.** `StoppedForTodayCard` ("37 marked…", outline **Open queue**); `AllCompleteCard` with a `success` check and every non-zero mark count.
- **Platform notices.** In-app browsers: open the page in Safari or Chrome so links open the Instagram app. iOS Safari: site data can be cleared after about 4 weeks, losing the Keep list. Dismissal stored in `localStorage`.

Rules enforced in `src/`:

- **Open in Instagram** is a real `<a href="https://instagram.com/<username>" target="_blank" rel="noopener noreferrer">` tap — never a redirect, never `instagram://`.
- Returning to the tab opens `CleanupReturnSheet` (see `CleanupReturnSheet/`).
- Never imply an account was unfollowed by us: "SafeUnfollow.app never unfollows for you. Your marks stay in this browser."
- Marks live in `safeunfollow-marks-v1`, survive a new export, are removed by **Clear Data**, never enter Zustand, never reach analytics by username.
- Touch targets ≥ 44px (48px primary), logical RTL spacing, `Handle` for every username.

Static rendition: no behaviour. ⚠️ `preview.html` predates the 2026-12-13 review and still shows the earlier layout (two stacked bars, underlined text buttons, "Undo @handle" in the footer); regenerate it from `src/`.
