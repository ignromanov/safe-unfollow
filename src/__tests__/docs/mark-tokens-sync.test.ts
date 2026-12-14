import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { MARK_STYLES } from '@/constants/mark-styles';

/**
 * The design system's `mark-*` tokens restate the colours of `src/constants/mark-styles.ts`, the
 * file the product renders from. A restated value drifts unless something compares it, so this
 * reads both and fails on the first difference.
 */
interface Token {
  name: string;
  value: { light: string; dark?: string };
}

const tokens = (
  JSON.parse(
    readFileSync(resolve(__dirname, '../../../design-system/tokens.json'), 'utf8')
  ) as { color: { tokens: Token[] } }
).color.tokens;

const byName = new Map(tokens.map(token => [token.name, token.value]));

/** `text-[oklch(0.5_0.2_12)]` → `oklch(0.5 0.2 12)`, for the class with the given prefix. */
function arbitrary(classes: string, prefix: string): string | undefined {
  for (const cls of classes.split(' ')) {
    if (cls.startsWith(`${prefix}[`)) return cls.slice(prefix.length + 1, -1).replace(/_/g, ' ');
  }
  return undefined;
}

describe('design-system mark tokens', () => {
  describe.each(['unfollowed', 'removed', 'followed', 'kept'] as const)('when the mark is %s', state => {
    const style = MARK_STYLES[state];

    it('should carry the chip, icon and button colours of MARK_STYLES', () => {
      expect(byName.get(`mark-${state}-fg`)).toEqual({
        light: arbitrary(style.chip, 'text-'),
        dark: arbitrary(style.chip, 'dark:text-'),
      });
      expect(byName.get(`mark-${state}-icon`)).toEqual({
        light: arbitrary(style.icon, 'text-'),
        dark: arbitrary(style.icon, 'dark:text-'),
      });
      expect(byName.get(`mark-${state}-bg`)).toEqual({ light: arbitrary(style.chip, 'bg-') });
      expect(byName.get(`mark-${state}-border`)).toEqual({
        light: arbitrary(style.chip, 'border-'),
      });
      expect(byName.get(`mark-${state}-button-bg`)).toEqual({
        light: arbitrary(style.button, 'bg-'),
      });
      expect(byName.get(`mark-${state}-button-border`)).toEqual({
        light: arbitrary(style.button, 'border-'),
      });
    });
  });
});
