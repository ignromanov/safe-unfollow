**Shipped in v1.9** (`src/components/cleanup/CleanupReturnSheet.tsx`, `src/components/cleanup/CleanupListBar.tsx`, and marked-row states in `src/components/AccountItem.tsx`). All handles are synthetic.

Three coordinated surfaces keep local cleanup progress accurate across the queue and direct `/results` browsing:

1. **Return question (`CleanupReturnSheet`).** An `ExportSheet` (bottom sheet below 640px, centred dialog from 640px). After the reader opens any profile — from the queue or any `AccountList` row — and comes back (`visibilitychange`, or blur/focus on desktop), it asks "What did you do with @mattcoffee_co?" (`<handle>` tag → `Handle`). It opens with focus on the sheet, not on an answer. Answers follow the relationship: **Unfollowed** (you follow them), **Removed follower** (they follow you), **Followed** (you don't follow them) — filled when there is one, equal outlines when there are two — then **Keep** (outline) and **Later** (ghost) side by side, then quiet **Blocked** and **Account gone**. The pace caption ("4 of 40 today · 6 free left") shows only when **Unfollowed** is possible; at the free cap it says the mark still saves. Every answer is recorded.
2. **List toggle (`CleanupListBar`).** Above the list once a mark exists. One label, **Show marked (14)** with `Eye`, `aria-pressed="true"` (tinted `primary/10`, `primary-strong`) when marked rows are in the list; default hides them. Beside it, the non-zero breakdown (`11 unfollowed · 2 removed · 1 blocked`). Never alters the badges or filter counts.
3. **Marked `AccountItem` rows (shown).** The profile stays a full `<a>`; `MarkChip` and a ghost **Undo** (`aria-label` "Undo @handle") are siblings outside it — stacked below 640px, inline at the end of the row from 640px.

Marks are stored only in local IndexedDB (`safeunfollow-marks-v1`), cleared by **Clear Data**, and never sent by username to analytics.

Static rendition: no behaviour. ⚠️ `preview.html` predates the 2026-12-13 review (drawn grabber, four stacked answers, flipping Hide/Show label, brand-tinted "Unfollowed" pill); regenerate it from `src/`.
