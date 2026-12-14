**Shipped in v1.9** (`src/components/cleanup/DailyQuotaBar.tsx`, gate cards `FreeQuotaReachedCard` and `PaceGateCard` in `src/components/cleanup/CleanupQueueStates.tsx`).

The daily unfollow pace for **SafeUnfollow.app**, always shown as both numbers (`"4 of 40 today"`):

- **Recommended pace vs free quota.** **40** is the recommended daily pace and **10** is the free part (`30 more unlock with Pro`, beside the Pro sparkle in `pro-fg`). Say "recommended daily pace", never "Instagram limit": Meta publishes no number, and 40 is the conservative end of third-party reports. Pro reads "No daily cap with Pro".
- **Variants.** `full` (entry and gate cards) adds the disclaimer and the young-account notice; `inline` (inside the active queue) is numbers, bar and the Pro line only.
- **Young account detection.** Earliest non-truncated `following` timestamp under 6 months old: pace **20**, **5** free (`15 more unlock with Pro`), disclaimer updates, a `CleanupNotice` explains why.
- **What counts.** Only **Unfollowed** marks count against today's local-calendar quota. **Removed follower**, **Followed**, **Blocked**, **Keep**, **Account gone** and **Later** never spend it; undoing an unfollow frees the slot.
- **The gate is before the action.** At the free cap the queue card becomes `FreeQuotaReachedCard` ("That is 10 of 10 for today", **Continue today** → `ProSheet` `source="quota"`, **Come back tomorrow**) and offers no next profile. Marks are never refused: an unfollow recorded from the return sheet past the cap is saved.
- **Pro past the recommended pace.** No hard cap. Once a day at `40` (or `20`), `PaceGateCard` replaces the next profile: **Stop for today** primary, **Continue anyway** outline. The confirmation lasts until local midnight.

The hatched locked segment plus explicit text keeps status off colour alone. Clearing browser storage resets local marks and quota; accepted by design.

Static rendition: no behaviour. ⚠️ `preview.html` predates the 2026-12-13 review (grey lock, pace dialog after a mark); regenerate it from `src/`.
