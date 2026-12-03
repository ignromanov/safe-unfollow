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
const zeroed = String.raw`:has\(ins\.adsbygoogle\[style\*='height: 0px'\]\)`;

describe('unfilled ad slots', () => {
  it.each(['data-ad-name', 'data-upload-ad-reserve', 'data-home-ad-reserve'])(
    'collapses [%s] once AdSense marks its unit unfilled',
    attr => {
      expect(css).toMatch(new RegExp(String.raw`\[${attr}\]${unfilled}[^{]*\{\s*display:\s*none;`));
    }
  );

  // Recorded on production 2026-12-03 (operator's console): AdSense set the unit's inline height
  // to 0px at 2.02 s and only marked it unfilled at 2.97 s. In between the reader saw the label
  // and "Remove ads" over nothing, then a second shift. Collapsing on the zeroed height makes it
  // one shift, a second earlier.
  it.each(['data-ad-name', 'data-upload-ad-reserve', 'data-home-ad-reserve'])(
    'collapses [%s] as soon as AdSense zeroes its unit, before the unfilled mark',
    attr => {
      expect(css).toMatch(new RegExp(String.raw`\[${attr}\]${zeroed}[^{]*\{\s*display:\s*none;`));
    }
  );
});
