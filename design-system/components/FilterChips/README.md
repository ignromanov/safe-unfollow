Grouped filter tiles on `/results`, from `src/components/FilterChips.tsx`. Each tile toggles one of eleven badge filters and shows what it would yield against the current selection.

The consumer provides `selectedFilters`, `onFiltersChange`, `filterCounts` and `candidateCounts` (null until measured; null disables nothing, zero disables the tile), and optional truncation flags that mark a count as overstated. Tiles sit in a two-column grid with 10px gaps under a group heading (12px, weight 900, uppercase, 0.1em tracking). Tile: 85px minimum height, 16px padding, 16px corners, a lucide 18px icon and a count pill (`radius-lg`). Active: `primary` fill with `primary-foreground`. Unavailable: 50% opacity and `aria-disabled`. Always set `aria-pressed`.

**Filter hints (Hybrid A, mobile-first):** A single sheet-level toggle (`min-h-11`, `aria-pressed`, Lucide `info` icon) sits beside `groupHint` and starts on, displaying a short sentence-case explanation (`filters.hints.<badge>`) directly beneath every chip label (including empty categories) and wiring `aria-describedby`. Using one header toggle avoids placing a second 44px button inside 170px mobile tiles. Hint colour uses `foreground/70` resting and `primary-foreground/90` active to clear WCAG AA on both light and dark surfaces.

Static rendition: no behaviour; a trimmed set of four tiles of the eleven with hints shown.
