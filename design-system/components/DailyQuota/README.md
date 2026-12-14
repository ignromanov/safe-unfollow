**Shipped in v1.9** (`src/components/cleanup/DailyQuotaBar.tsx`; gates `FreeQuotaReachedCard`, `PaceGateCard` in `CleanupQueueStates.tsx`; locked answers in `CleanupReturnSheet.tsx`).

- **Both numbers, always:** `4 of 40 today`. **40** is the recommended daily pace (**20** for an export whose earliest follow is under 6 months old), **10** free (**5**). Say "recommended daily pace", never "Instagram limit". Pro: "No daily cap with Pro".
- **What counts:** the four Instagram actions — **Unfollowed**, **Removed follower**, **Followed**, **Blocked** — from the queue and from the list, on one local-calendar day (`QUOTA_ACTIONS`, `countActionsToday`). Keep, Account gone and Later spend nothing; an undo frees the slot.
- **Variants:** `full` (entry and gate cards) adds the disclaimer and the young-account notice; `inline` is numbers, bar and the Pro line.
- **At the free limit:** the queue offers no next profile (`FreeQuotaReachedCard`), and the return sheet shows the Instagram-action answers locked: dimmed, `pro-outline` + `pro-run-twice`, ProMark, a press opens `ProSheet` `source="quota"` and saves nothing; **Continue today** above them. Keep, Later and Account gone still answer.
- **Pro past the pace:** `PaceGateCard` once a day before the next profile (**Stop for today** / **Continue anyway**), until local midnight.

The hatched segment plus text keeps the state off colour alone. Clearing storage resets marks and quota; accepted by design.

Static rendition: no behaviour. ⚠️ `preview.html` predates the 2026-12-13 reviews; regenerate it from `src/`.
