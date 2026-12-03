import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Operator, 2026-12-03: an ad slot AdSense could not fill showed its "Advertisement" label,
 * an empty box and "Remove ads" over nothing. styles.css collapses it instead. jsdom applies
 * no stylesheet, so this reads the rule, as pro-head-flag.test does for the Pro flag.
 */
const css = readFileSync(resolve(__dirname, '../../styles.css'), 'utf8');
const unfilled = String.raw`:has\(ins\.adsbygoogle\[data-ad-status='unfilled'\]\)`;

describe('unfilled ad slots', () => {
  it.each(['data-ad-name', 'data-upload-ad-reserve', 'data-home-ad-reserve'])(
    'collapses [%s] once AdSense marks its unit unfilled',
    attr => {
      expect(css).toMatch(new RegExp(String.raw`\[${attr}\]${unfilled}[^{]*\{\s*display:\s*none;`));
    }
  );
});
