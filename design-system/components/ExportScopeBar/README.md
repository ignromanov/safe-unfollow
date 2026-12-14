**New in this revision, not in `src/` yet.** How much of the list a file holds, drawn the same way as `DailyQuotaBar` (v1.9, `src/components/cleanup/DailyQuotaBar.tsx`): one set of anatomy for "what is free, what Pro opens", wherever it appears. Used by ExportDialog in the chooser and on the free receipt.

Anatomy, top to bottom:

- **Count line**: "<rows> of <total> in the file", 14px semibold, tabular figures. On the right, 12px `muted-foreground`: "Free", or "Pro" once unlocked. Both numbers always; the line wraps under itself in long languages.
- **Bar**: 8px high, fully rounded, `muted` track, `aria-hidden`. The free part is `primary` with a **5px minimum width** (10 of 1,284 is under 1% and would vanish); the part Pro opens is the hatched `pro-fg` stripe at 40% opacity: `repeating-linear-gradient(135deg, var(--pro-fg) 0 2px, transparent 2px 6px)`.
- **Pro line**: the Lucide sparkle in `pro-fg`, 14px, and "<rest> more with Pro" in 12px `muted-foreground`. Free only.

Variants:

| Variant | When                       | Shows                                              |
| ------- | -------------------------- | -------------------------------------------------- |
| `free`  | free reader, view above 30 | count line + "Free", primary + hatched, Pro line   |
| `pro`   | unlocked                   | "<n> of <n> in the file" + "Pro", full primary bar |
| none    | view of 30 rows or fewer   | not rendered: the file is whole                    |

Rules: never on its own as a status; the count line is the accessible content, the bar decorates it. The bar follows the reading direction (it starts on the right in Arabic). No percentages, no price, no "N left" pressure wording. The 5px floor is a drawing minimum, never a claim: the numbers in the count line are exact.

Props, proposed: `rows: number`, `total: number`, `isPro: boolean`. Rows come from `freeSampleLimit` (`src/lib/export/free-tier.ts`), so the bar and the file cannot disagree.

Static rendition: no behaviour.
