**Shipped in v1.9** (`src/components/cleanup/CleanupQueueCard.tsx`, paired with `DailyQuotaBar.tsx` and `CleanupReturnSheet.tsx`). Numbers on screen (`37 of 218`, `4 of 40`) are illustrative, and all handles are synthetic.

The one-by-one cleanup mode on `/results` (not rendered on `/sample`), ordered oldest-follow-first across `notFollowingBack`:

- **Compact entry card (default).** Shows the **Cleanup queue** heading, summary (`37 of 218 • 6 free left`), embedded `DailyQuotaBar`, and a full-width **Start one by one** button (`min-h-11`).
- **Active one-by-one card.** Shows the counter (`38 of 218`), a **Collapse** control, the overall progress track, `DailyQuotaBar`, the current account (`@build.jason23`, `translate="no"`) with `"Following since March 2021 • not following back"`, a 48px primary **Open in Instagram** link, a 3-column row of 44px outline marks (**Unfollowed**, **Keep**, **Later**), a quiet footer row with underlined **Account gone** and **Undo @mattcoffee_co** (`primary-strong`), and the local-marks disclosure.
- **Done for today / All reviewed.** When the user chooses **Come back tomorrow** or **Stop for today**, the card settles into **Done for today** (`37 marked. The queue continues tomorrow where you stopped.`) with an **Open queue** link (`primary-strong`) to resume. When every candidate is marked, it renders a completion summary with `success` check icon and per-state counts.
- **Two dismissible platform notices.** In embedded in-app browsers, reminds the reader to open the page in Safari or Chrome so links open the Instagram app; on iOS Safari, warns that Safari can clear saved site data after about 4 weeks (losing the Keep list). Dismiss state is stored locally in `localStorage`.

Rules enforced in `src/`:

- **Open in Instagram** is always a real `<a href="https://instagram.com/<username>" target="_blank" rel="noopener noreferrer">` tap — never a redirect and never `instagram://` — so iOS and Android hand off cleanly to the Instagram app.
- Returning to the tab triggers `CleanupReturnSheet` (see `CleanupReturnSheet/` for that sheet and the `/results` marked-row controls).
- Never imply an account was unfollowed on Instagram: **SafeUnfollow.app** never acts on Instagram or contacts it. Copy always reads `"SafeUnfollow.app never unfollows for you. Your marks stay in this browser."`
- Marks live in their own IndexedDB database (`safeunfollow-marks-v1`) so they survive uploading a new Instagram export and are removed by **Clear Data**. They never enter Zustand, and usernames never enter analytics.
- Interactive targets are at least 44px (`min-h-11`, 48px primary `min-h-12`) with logical RTL spacing and `translate="no"` on handles.

Static rendition: no behaviour.
