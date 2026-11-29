import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import { it, expect } from 'vitest';
import { describeDist } from '../utils/dist-gate';

/**
 * v1.8 task 08: the `#su-pro-flag` script must reach every prerendered page that bootstraps GA4,
 * and run before it — otherwise a Pro owner's first load fires gtag.js and Funding Choices before
 * anything can say no. `pro-head-flag.test.ts` proves it for `index.html` as written; this suite
 * proves the prerender kept it (vite-react-ssg rewrites `<head>` and strips its comments).
 *
 * `describeDist`: runs only against a real `dist/`, which only `ci.yml` builds before the tests;
 * under `EXPECT_DIST` a missing `dist/` fails instead of skipping (GH#159).
 */
const dist = resolve(__dirname, '../../../dist');
const built = existsSync(dist) && existsSync(join(dist, 'index.html'));
const GA4_ID = 'G-JQFNBYQQXZ';
const FLAG = 'id="su-pro-flag"';

function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(full);
    return entry.name.endsWith('.html') ? [full] : [];
  });
}

describeDist('Pro flag in prerendered pages', built, () => {
  it('finds prerendered pages that bootstrap GA4', () => {
    // Guards the guard: an empty set would pass the check below for the wrong reason.
    const withGa = htmlFiles(dist).filter(file => readFileSync(file, 'utf-8').includes(GA4_ID));
    expect(withGa.length).toBeGreaterThan(0);
  });

  it('puts the flag before GA4 on every page that bootstraps it', () => {
    const offenders = htmlFiles(dist)
      .map(file => ({ file, html: readFileSync(file, 'utf-8') }))
      .filter(({ html }) => html.includes(GA4_ID))
      .filter(({ html }) => {
        const flag = html.indexOf(FLAG);
        return flag === -1 || flag > html.indexOf(GA4_ID);
      })
      .map(({ file }) => relative(dist, file));

    expect(offenders).toEqual([]);
  });
});
