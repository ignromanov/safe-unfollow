import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { expect, it } from 'vitest';
import { describeDist } from '../utils/dist-gate';

/**
 * v1.8 · 09 · события v1.8: the Pro visit counter runs only in the lazy
 * `pro-validation` chunk, which a reader without a license never downloads.
 * Its storage key is the marker: a string literal that survives minification.
 * The control requires it in *some* chunk, so a renamed key fails here by name
 * instead of turning "absent from the entry" into a pass.
 */
const dist = resolve(__dirname, '../../../dist');
const built = existsSync(join(dist, 'index.html'));
const MARKER = 'su-pro-last-visit';

describeDist('the Pro visit counter stays out of the entry chunk', built, () => {
  const assets = join(dist, 'assets');
  const jsFiles = () => readdirSync(assets).filter(f => f.endsWith('.js'));
  const read = (file: string) => readFileSync(join(assets, file), 'utf8');

  it('ships the counter in some chunk (control)', () => {
    expect(jsFiles().some(file => read(file).includes(MARKER))).toBe(true);
  });

  it('keeps it out of app-*.js', () => {
    const entries = jsFiles().filter(f => /^app-.*\.js$/.test(f));
    expect(entries).toHaveLength(1);
    expect(read(entries[0])).not.toContain(MARKER);
  });
});
