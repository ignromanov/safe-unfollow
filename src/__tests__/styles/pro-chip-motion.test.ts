import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * v1.8 · 06 (operator, 2026-11-30): the available header chip's "twice round" keys on
 * data-pro-intro, which AccountListSection sets once per tab session — keyed on
 * data-results-view it replayed on every Back, language switch and return to results.
 * At rest the chip makes one pass every 30s. Both only without reduced motion.
 */
const css = readFileSync(resolve(__dirname, '../../styles.css'), 'utf8');
const motion = css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference)'));

describe('the available Pro chip motion', () => {
  it('plays the results intro from data-pro-intro, not from every results view', () => {
    expect(motion).toMatch(/html:has\(\[data-pro-intro\]\) \[data-pro-header\] \.pro-outline \{/);
    expect(css).not.toMatch(/html:has\(\[data-results-view\]\) \[data-pro-header\] \.pro-outline/);
  });

  it('repeats one pass every 30s at rest', () => {
    expect(motion).toMatch(
      /\[data-pro-header\] \.pro-outline \{\s*animation: su-run-idle 30s linear \d+s infinite;/
    );
  });
});
