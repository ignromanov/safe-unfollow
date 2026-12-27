/**
 * The figure must stand out from its tile in both themes and in every hue. It is a graphic, not
 * text, so the bar is 3:1; the strip of light along its edge is decoration and has none. The tones are computed
 * in CSS from the tokens, so this repeats that arithmetic over the tokens read from styles.css.
 */
import { describe, expect, it } from 'vitest';
import { AVATAR_HUES, type AvatarHue } from '@/lib/username-avatar';
import { contrastRatio, oklchToRgb, readThemeTokens } from '@tests/utils/contrast';

/** WCAG 1.4.11: what a graphic needs to be told from its surroundings. */
const GRAPHIC = 3;

describe.each(['light', 'dark'] as const)('avatar tones, %s theme', theme => {
  const tokens = readThemeTokens(theme);
  const value = (name: string): number => {
    const number = Number(tokens[`--avatar-${name}`]);
    if (!Number.isFinite(number)) throw new Error(`--avatar-${name} is not a number in ${theme}`);
    return number;
  };
  const tone = (part: string, { hue, chroma }: AvatarHue) =>
    oklchToRgb(
      value(`${part}-l`),
      value(`${part}-c`) * chroma,
      264 + (hue - 264) * value('spread')
    );

  it.each(AVATAR_HUES)('should tell the figure from the tile at hue $hue', hue => {
    // The tile is a gradient between these two, so its ends are the worst cases.
    for (const end of ['sky', 'ground']) {
      const ratio = contrastRatio(tone('figure', hue), tone(end, hue));
      expect(ratio, end).toBeGreaterThanOrEqual(GRAPHIC);
    }
  });

  it('should keep the light lighter than the tile: a darker strip read as a shadow', () => {
    expect(value('light-l')).toBeGreaterThan(value('sky-l'));
    expect(value('light-l')).toBeGreaterThan(value('ground-l'));
  });
});
