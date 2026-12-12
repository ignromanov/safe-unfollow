**Shipped in v1.9** (`src/components/cleanup/DailyQuotaBar.tsx`, `FreeQuotaReachedCard` in `src/components/cleanup/CleanupQueueCard.tsx`, and `src/components/cleanup/CleanupPaceDialog.tsx`).

The daily unfollow pace for **SafeUnfollow.app**, always shown as both numbers (`"4 of 40 today"`):

- **Recommended pace vs free quota.** **40** is the recommended daily pace and **10** is the free part (`30 more unlock with Pro`). Say `"recommended daily pace"`, never `"Instagram limit"`: Meta publishes no number, and 40 is the conservative end of third-party reports.
- **Young account detection.** When the earliest non-truncated `following` timestamp in the uploaded export is under 6 months (`< 180` days) old, the recommended daily pace drops to **20** with **5** free (`15 more unlock with Pro`), the disclaimer updates dynamically (`"20 is the recommended daily pace, not an Instagram limit."`), and an info notice explains why.
- **What counts.** Only `unfollowed` marks count against today's local-calendar quota (`dayKey` in the browser's local timezone). **Keep**, **Account gone**, and **Later** never spend quota, and undoing an unfollow frees the slot.
- **Free quota reached.** Replaces the queue card with `"That is 10 of 10 for today"` (or `5 of 5` on young accounts), **Continue today** (opens `ProSheet` with `source="quota"`), and **Come back tomorrow** (free exit into `"Done for today"`).
- **Pro past recommended pace.** Pro has no hard daily cap; once per day when crossing `40` (or `20` for young accounts), `CleanupPaceDialog` (built on `ExportSheet`) asks first with **Stop for today** as the primary action and **Continue anyway** as the secondary outline action.

The hatched locked bar segment plus explicit text keeps status off colour alone. Clearing browser storage resets local marks and quota; that is accepted by design.

Static rendition: no behaviour.
