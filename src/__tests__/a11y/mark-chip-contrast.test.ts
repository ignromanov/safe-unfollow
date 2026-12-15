/**
 * The cleanup marks' colours (`MARK_STYLES`): the chip label over its own tint, and the icon on
 * the card a button sits on. Measured from the rendered `MarkChip`, not from a recorded number,
 * so the palette and this gate fail together. Same instruments as `badge-chip-contrast.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { contrastRatio, over, token, WCAG_AA_NORMAL } from '@tests/utils/contrast';
import { paintedColour, paletteColour, THEMES } from '@tests/utils/tailwind-colour';
import { MarkChip } from '@/components/cleanup/cleanup-ui';
import { MARK_STYLES } from '@/constants/mark-styles';
import { CLEANUP_MARK_STATES } from '@/lib/cleanup/marks-db';

const ACCESSIBILITY_MD = resolve(process.cwd(), 'docs/accessibility.md');
const CLAIMS_AA = /WCAG\s*2\.1\s*AA/i.test(readFileSync(ACCESSIBILITY_MD, 'utf8'));
/** WCAG 1.4.11: icons are graphical objects. */
const NON_TEXT = 3;

function renderChips(): HTMLElement[] {
  const { container } = render(
    createElement(
      'div',
      null,
      CLEANUP_MARK_STATES.map(state => createElement(MarkChip, { key: state, state }))
    )
  );
  return Array.from(container.querySelectorAll<HTMLElement>('[data-mark]'));
}

describe('cleanup mark colours', () => {
  it('renders one chip per mark state — the instrument fired', () => {
    const chips = renderChips();
    expect(chips.map(chip => chip.dataset.mark)).toEqual([...CLEANUP_MARK_STATES]);
  });

  for (const theme of THEMES) {
    it.runIf(CLAIMS_AA)(`${theme}: every chip label clears 4.5:1 over its own tint`, () => {
      const card = token(theme, '--card');
      const failures = renderChips().flatMap(chip => {
        const tint = paintedColour(chip.className, 'bg-', theme);
        const label = paintedColour(chip.className, 'text-', theme);
        const ratio = contrastRatio(label.rgb, over(tint.rgb, tint.alpha, card));
        return ratio < WCAG_AA_NORMAL ? [`${chip.dataset.mark} ${ratio.toFixed(2)}:1`] : [];
      });
      expect(failures, `below 4.5:1 in ${theme}`).toEqual([]);
    });

    it.runIf(CLAIMS_AA)(`${theme}: every mark icon clears 3:1 on --card`, () => {
      const card = token(theme, '--card');
      const failures = CLEANUP_MARK_STATES.flatMap(state => {
        const icon = paintedColour(MARK_STYLES[state].icon, 'text-', theme);
        const ratio = contrastRatio(over(icon.rgb, icon.alpha, card), card);
        return ratio < NON_TEXT ? [`${state} ${ratio.toFixed(2)}:1`] : [];
      });
      expect(failures, `below 3:1 in ${theme}`).toEqual([]);
    });
  }

  it('gives every mark its own colour', () => {
    const tints = renderChips().map(chip => {
      const tint = paintedColour(chip.className, 'bg-', 'light');
      return tint.rgb.map(v => v.toFixed(3)).join(',') + `/${tint.alpha}`;
    });
    expect(new Set(tints).size).toBe(CLEANUP_MARK_STATES.length);
  });

  it('control: a zinc-300 label would fail over the first tint', () => {
    const chip = renderChips()[0]!;
    const tint = paintedColour(chip.className, 'bg-', 'light');
    const ratio = contrastRatio(
      paletteColour('zinc-300'),
      over(tint.rgb, tint.alpha, token('light', '--card'))
    );
    expect(ratio).toBeLessThan(WCAG_AA_NORMAL);
  });

  it('the published AA claim is still there, so the conditionals above ran', () => {
    expect(CLAIMS_AA).toBe(true);
  });
});
