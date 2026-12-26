/**
 * The list icons are graphics that name a list, so WCAG 1.4.11 asks 3:1 of them, both on
 * `--card` and on the tint behind the icon (its own colour at 13% over the card).
 * Colours are read from `LIST_VISUALS` and `src/styles.css`, never restated here.
 */
import { describe, expect, it } from 'vitest';
import { contrastRatio, over, token } from '@tests/utils/contrast';
import { paintedColour, paletteColour, THEMES } from '@tests/utils/tailwind-colour';
import { LIST_VISUALS } from '@/components/results/list-visuals';

const WCAG_AA_GRAPHIC = 3;
const TINT_ALPHA = 0.13;

describe('list icons clear 3:1', () => {
  for (const theme of THEMES) {
    for (const [id, { colorClass }] of Object.entries(LIST_VISUALS)) {
      it(`${theme}: ${id} on --card and on its own tint`, () => {
        const card = token(theme, '--card');
        const colour = paintedColour(colorClass, 'text-', theme);
        const opacity = Number(colorClass.match(/(?:^|\s)opacity-(\d+)/)?.[1] ?? 100) / 100;
        const tint = over(colour.rgb, TINT_ALPHA * opacity, card);

        for (const surface of [card, tint]) {
          const ink = over(colour.rgb, colour.alpha * opacity, surface);
          expect(contrastRatio(ink, surface)).toBeGreaterThanOrEqual(WCAG_AA_GRAPHIC);
        }
      });
    }
  }

  it('control: amber-400, the old pending icon, fails on light --card', () => {
    expect(contrastRatio(paletteColour('amber-400'), token('light', '--card'))).toBeLessThan(
      WCAG_AA_GRAPHIC
    );
  });
});
