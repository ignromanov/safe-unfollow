**Shipped in v1.9** (`src/components/cleanup/CleanupReturnSheet.tsx`, `MarkedControls.tsx`, marked rows in `src/components/AccountItem.tsx`). Handles are synthetic.

1. **Return question.** An `ExportSheet` after the reader returns from a profile opened in the queue or the list. "What did you do with @mattcoffee_co?", focus on the sheet, the limit caption. Coloured `AnswerButton`s follow the relationship (**Unfollowed** / **Removed follower** / **Followed**), then **Keep** and **Later**, then **Blocked** and **Account gone**. At the free limit the Instagram actions are locked behind Pro (Pro outline running its light; a press opens Pro) under a **Continue today** primary. After a list profile: **Stop asking after profiles from the list: Until tomorrow · Until I turn it back on** (`su-cleanup-ask-paused`); the queue always asks. Questions come back from the count line (**Turn on**).
2. **Showing marked rows**, inside the existing UI: the count line ("Showing 203 of 218 · 19 marked hidden · **Show**", the count flashing when it changes) and **Your marks** chips in the filter sheet, one per mark with rows, pressed when shown. Both report `cleanup_marked_toggle` with their `surface`.
3. **Marked rows.** `MarkChip` (the mark's colour, round, icon + word) is the first chip of the badge row; an icon-only **Undo** sits at the row's end outside the link. One line. A row just marked into a hidden state dims for 1.6 s, then leaves the list.

Marks are stored only in local IndexedDB (`safeunfollow-marks-v1`), cleared by **Clear Data**, never sent by username.

Static rendition: no behaviour. ⚠️ `preview.html` predates the 2026-12-13 reviews; regenerate it from `src/`.
