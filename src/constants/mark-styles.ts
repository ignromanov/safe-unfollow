// The cleanup marks' colours, one per state, shared by the list chip, the answer buttons in the
// return sheet and the queue card, and the filter chips. The same colour on the button that sets
// a mark and on the chip it leaves behind is how the reader connects the two.
//
// Marks are the reader's notes, not facts from the export, so they keep a different shape from
// the eleven relationship badges (round, sentence case, with an icon) even where a hue is near
// one of theirs. Each label carries a dark: variant for the same reason BADGE_STYLES does: one
// lightness cannot clear 4.5:1 against both themes' --card. Ratios are recomputed from this file
// by `a11y/mark-chip-contrast.test.ts`, never recorded here.
import type { CleanupMarkState } from '@/lib/cleanup/marks-db';

export interface MarkStyle {
  /** Tint, border and label for the chip and the button that sets it. */
  readonly chip: string;
  /** Icon colour on card or background (also the chip's icon). */
  readonly icon: string;
  /** Fill and border of the answer button that sets this mark; its label stays --foreground. */
  readonly button: string;
}

export const MARK_STYLES: Record<CleanupMarkState, MarkStyle> = {
  unfollowed: {
    chip: 'bg-[oklch(0.62_0.2_12_/_0.12)] border-[oklch(0.62_0.2_12_/_0.35)] text-[oklch(0.5_0.2_12)] dark:text-[oklch(0.74_0.15_12)]',
    icon: 'text-[oklch(0.55_0.21_12)] dark:text-[oklch(0.72_0.16_12)]',
    button:
      'bg-[oklch(0.62_0.2_12_/_0.1)] border-[oklch(0.62_0.2_12_/_0.4)] hover:bg-[oklch(0.62_0.2_12_/_0.18)]',
  },
  removed: {
    chip: 'bg-[oklch(0.72_0.16_60_/_0.14)] border-[oklch(0.72_0.16_60_/_0.4)] text-[oklch(0.5_0.13_60)] dark:text-[oklch(0.78_0.14_60)]',
    icon: 'text-[oklch(0.58_0.15_60)] dark:text-[oklch(0.76_0.15_60)]',
    button:
      'bg-[oklch(0.72_0.16_60_/_0.12)] border-[oklch(0.72_0.16_60_/_0.45)] hover:bg-[oklch(0.72_0.16_60_/_0.2)]',
  },
  followed: {
    chip: 'bg-[oklch(0.62_0.16_245_/_0.12)] border-[oklch(0.62_0.16_245_/_0.35)] text-[oklch(0.5_0.16_245)] dark:text-[oklch(0.74_0.12_245)]',
    icon: 'text-[oklch(0.55_0.17_245)] dark:text-[oklch(0.72_0.13_245)]',
    button:
      'bg-[oklch(0.62_0.16_245_/_0.1)] border-[oklch(0.62_0.16_245_/_0.4)] hover:bg-[oklch(0.62_0.16_245_/_0.18)]',
  },
  cancelled: {
    chip: 'bg-[oklch(0.62_0.16_300_/_0.12)] border-[oklch(0.62_0.16_300_/_0.35)] text-[oklch(0.5_0.16_300)] dark:text-[oklch(0.74_0.12_300)]',
    icon: 'text-[oklch(0.55_0.17_300)] dark:text-[oklch(0.72_0.13_300)]',
    button:
      'bg-[oklch(0.62_0.16_300_/_0.1)] border-[oklch(0.62_0.16_300_/_0.4)] hover:bg-[oklch(0.62_0.16_300_/_0.18)]',
  },
  blocked: {
    chip: 'bg-foreground border-foreground text-background',
    icon: 'text-foreground',
    button: 'bg-card border-foreground/40 hover:bg-accent',
  },
  kept: {
    chip: 'bg-[oklch(0.68_0.15_155_/_0.13)] border-[oklch(0.68_0.15_155_/_0.38)] text-[oklch(0.48_0.12_155)] dark:text-[oklch(0.78_0.14_155)]',
    icon: 'text-[oklch(0.55_0.14_155)] dark:text-[oklch(0.75_0.15_155)]',
    button:
      'bg-[oklch(0.68_0.15_155_/_0.11)] border-[oklch(0.68_0.15_155_/_0.42)] hover:bg-[oklch(0.68_0.15_155_/_0.19)]',
  },
  gone: {
    chip: 'bg-card border-dashed border-muted-foreground/60 text-muted-foreground',
    icon: 'text-muted-foreground',
    button: 'bg-card border-dashed border-muted-foreground/60 hover:bg-accent',
  },
};
