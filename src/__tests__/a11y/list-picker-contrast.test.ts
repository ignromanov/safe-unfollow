/**
 * The text of the list rail and the list menu, which is read off the render: the muted names,
 * the open name, the count pill and the labels over a list's own tint.
 */
import { createElement } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { contrastRatio, over, token, WCAG_AA_NORMAL } from '@tests/utils/contrast';
import { paintedColour, THEMES, type Theme } from '@tests/utils/tailwind-colour';
import { listPickerProps } from '@tests/utils/list-picker-props';
import { ListMenu } from '@/components/results/ListMenu';
import { ListRail } from '@/components/results/ListRail';
import { ACCOUNT_LISTS, LIST_VISUALS, MAIN_LISTS } from '@/components/results/list-visuals';

const part = (root: Element, slot: string) => {
  const found = root.querySelector(`[data-slot="${slot}"]`);
  if (!found) throw new Error(`no ${slot} rendered`);
  return found.getAttribute('class') ?? '';
};
const ratio = (className: string, theme: Theme, surface = token(theme, '--background')) => {
  const ink = paintedColour(className, 'text-', theme);
  return contrastRatio(over(ink.rgb, ink.alpha, surface), surface);
};
const rail = () =>
  render(createElement(ListRail, { ...listPickerProps(), onOpenMenu: vi.fn(), menuOpen: false }));

describe('list rail text clears 4.5:1', () => {
  for (const theme of THEMES) {
    it(`${theme}: names on the page, muted and open`, () => {
      rail();
      for (const name of [/Mutuals/, /Not following back/, /All lists/]) {
        const button = screen.getByRole('button', { name });
        expect(ratio(part(button, 'list-name'), theme)).toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
      }
    });

    it(`${theme}: count on its pill`, () => {
      rail();
      const button = screen.getByRole('button', { name: /Mutuals/ });
      const fill = paintedColour(part(button, 'list-count'), 'bg-', theme);
      expect(ratio(part(button, 'list-count-text'), theme, fill.rgb)).toBeGreaterThanOrEqual(
        WCAG_AA_NORMAL
      );
    });
  }
});

describe('open menu row text clears 4.5:1 on the list tint', () => {
  for (const theme of THEMES) {
    for (const list of [...MAIN_LISTS, ...ACCOUNT_LISTS]) {
      it(`${theme}: ${list}`, () => {
        const { container } = render(
          createElement(ListMenu, { ...listPickerProps({ openList: list }), onCombine: vi.fn() })
        );
        const row = container.querySelector('[aria-current="true"]')!;
        const colour = paintedColour(LIST_VISUALS[list].colorClass, 'text-', theme);
        const tint = over(colour.rgb, 0.13, token(theme, '--background'));

        for (const slot of ['list-name', 'list-count']) {
          expect(ratio(part(row, slot), theme, tint)).toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
        }
      });
    }
  }
});
