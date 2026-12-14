**Shipped in v1.9** (`src/components/cleanup/CleanupQueueCard.tsx`, states in `CleanupQueueStates.tsx`, parts in `cleanup-ui.tsx`). Numbers on screen are illustrative; handles are synthetic.

The one-by-one cleanup mode, oldest-follow-first across `notFollowingBack`, on its own page `/cleanup` (`CleanupQueueSection`; not available for `/sample`). On `/results`, `CleanupInvite` leads there: under the filter card in the desktop sidebar, under the list in the single column. Progress and today's limit on two lines, then the list-question switch ("Ask what I did after opening a profile from the list"; off lasts until tomorrow).

- **The page.** **Back to results**, the H1 **Cleanup queue**, one line of how it works, then the active card with `hideHeading` and no Collapse. (The compact entry state remains for embedding, unused on `/results`.)
- **Active card.** Heading + `38 of 218` and **Collapse**; platform notices before the link; a polite live status with the last mark (`MarkChip`) and **Undo**; the account (avatar, `Handle`, _Not following back_ chip, "Following since …"); **Open in Instagram** (`buttonVariants({ size: 'lg' })` on a real `<a>`); `AnswerButton`s **Unfollowed**, **Keep**, **Later**, then **Blocked**, **Account gone**, each in its mark colour; the inline `DailyQuotaBar`; the disclosure. Focus moves to the next account after an answer.
- **Gates before the next profile.** `FreeQuotaReachedCard` at the free limit (the four Instagram actions share it with marks made from the list); `PaceGateCard` for Pro at the recommended pace, once a day.
- **Done for today / All reviewed.** `StoppedForTodayCard`, `AllCompleteCard` with every non-zero mark.

Rules in `src/`: a real `https://instagram.com/<username>` link, never `instagram://`; "SafeUnfollow.app never unfollows for you. Your marks stay in this browser."; marks in `safeunfollow-marks-v1`, never in Zustand or analytics by username; ≥ 44px targets; `Handle` for every username.

Static rendition: no behaviour. `preview.html` regenerated from `src/` on 2026-12-14.
