import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { contrastRatio, token, WCAG_AA_NORMAL } from '@tests/utils/contrast';
import { THEMES } from '@tests/utils/tailwind-colour';

/**
 * Article text against WCAG 2.1 AA, which docs/accessibility.md promises. The colours are read out
 * of the `.docs-prose` rules, so a colour added there is measured without editing this file.
 */
const CSS = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf-8');
const start = CSS.indexOf('.docs-prose {');
const PROSE = CSS.slice(start, CSS.indexOf('\n}\n', start));

const colours = (property: string) => [
  ...new Set(
    [...PROSE.matchAll(new RegExp(`(?:^|[\\s;{])${property}:\\s*var\\((--[\\w-]+)\\)`, 'g'))].map(
      m => m[1]!
    )
  ),
];

describe('.docs-prose text', () => {
  it('declares the colours this file measures', () => {
    expect(colours('color')).toEqual(
      expect.arrayContaining(['--primary-strong', '--muted-foreground'])
    );
    expect(colours('background')).toEqual(expect.arrayContaining(['--muted', '--background']));
  });

  for (const theme of THEMES) {
    it(`clears 4.5:1 on the page in ${theme}`, () => {
      const low = ['--foreground', ...colours('color')].filter(
        name => contrastRatio(token(theme, name), token(theme, '--background')) < WCAG_AA_NORMAL
      );
      expect(low).toEqual([]);
    });

    it(`clears 4.5:1 for text and links on a tinted surface in ${theme}`, () => {
      for (const surface of colours('background')) {
        for (const name of ['--foreground', '--primary-strong']) {
          expect(
            contrastRatio(token(theme, name), token(theme, surface)),
            `${name} on ${surface}`
          ).toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
        }
      }
    });
  }
});
