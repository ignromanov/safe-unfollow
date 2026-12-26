/**
 * The eyes must stay readable on the body in both themes and in every hue. The tones are computed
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
  const tone = (part: string, { hue, chroma }: AvatarHue, depth = 0) =>
    oklchToRgb(
      value(`${part}-l`) - depth,
      value(`${part}-c`) * chroma,
      264 + (hue - 264) * value('spread')
    );

  it.each(AVATAR_HUES)('should keep the eyes readable at hue $hue', hue => {
    for (const depth of [0, 0.035]) {
      const ratio = contrastRatio(tone('ink', hue), tone('body', hue, depth));
      expect(ratio).toBeGreaterThanOrEqual(GRAPHIC);
    }
  });

  it('should keep the eyes darker than the body: light eyes looked like a zombie’s', () => {
    expect(value('ink-l')).toBeLessThan(value('body-l') - 0.035);
  });
});
