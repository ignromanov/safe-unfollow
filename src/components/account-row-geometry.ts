// The row is the avatar tile inside its padding: 44 + 2 * 14 on phones, 48 + 2 * 14 from md.
// The two text lines (22 + 2 + 20, or 24 + 2 + 20) are never taller than the tile. A date that
// wraps, and labels on phones, make a row taller; the virtualiser measures those rows.
const ROW = { mobile: 72, desktop: 76 } as const;

/** Shared with the skeleton row, which has to be the same box. */
export const ROW_PADDING = 'py-3.5 ps-4 pe-3 md:ps-7 md:pe-7';
export const ROW_GAP = 'gap-3 md:gap-4';
export const ROW_TILE = 'size-11 shrink-0 rounded-2xl md:size-12';

/**
 * The line above every row but the first, from the text's start edge (padding + tile + gap) to
 * the card's edge. Drawn over the row, so it adds nothing to its height.
 */
export const ROW_HAIRLINE =
  'relative before:absolute before:top-0 before:end-0 before:start-18 before:h-px before:bg-border md:before:start-23';

export function estimateRowHeight({ desktop }: { desktop: boolean }): number {
  return desktop ? ROW.desktop : ROW.mobile;
}
