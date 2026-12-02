import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

import { expect, it } from 'vitest';
import { describeDist } from '../utils/dist-gate';

/**
 * The prerendered pages carry the one site name and no keywords tag (#380). The source-level half
 * is `docs/brand-naming.test.ts`; this reads the built pages, which come from a separate pass
 * through `vite/ssg-meta-injector.ts`.
 *
 * `describeDist`: a dist-less local run SKIPS this, which is not a pass; under `EXPECT_DIST` it
 * FAILS instead (GH#159).
 */
const root = resolve(__dirname, '../../..');
const dist = join(root, 'dist');

function walkHtml(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walkHtml(path);
    return name.endsWith('.html') ? [path] : [];
  });
}

const toPosix = (path: string) => path.split(sep).join('/');

/**
 * Pages the injector wrote: not docs (Jekyll's), and not files `public/` ships verbatim, such as
 * the search-console verification pages. Derived from `public/`, not listed.
 */
function htmlFiles(): string[] {
  const publicDir = join(root, 'public');
  const copied = new Set(walkHtml(publicDir).map(f => toPosix(relative(publicDir, f))));
  return walkHtml(dist).filter(f => {
    const rel = toPosix(relative(dist, f));
    return !rel.startsWith('docs/') && !copied.has(rel);
  });
}

describeDist(
  'prerendered pages name the site one way',
  existsSync(join(dist, 'index.html')),
  () => {
    const pages = () =>
      htmlFiles().map(path => ({
        name: toPosix(relative(dist, path)),
        html: readFileSync(path, 'utf8'),
      }));

    it('reads the prerendered pages, not an empty set', () => {
      expect(pages().length).toBeGreaterThan(20);
    });

    it('every page has exactly one og:site_name, and it is SafeUnfollow.app', () => {
      const offenders = pages()
        .filter(({ html }) => {
          const all = [...html.matchAll(/<meta property="og:site_name" content="([^"]*)"/g)];
          return all.length !== 1 || all[0][1] !== 'SafeUnfollow.app';
        })
        .map(({ name }) => name);
      expect(offenders).toEqual([]);
    });

    it('no page carries a keywords meta', () => {
      expect(
        pages()
          .filter(({ html }) => /<meta\s+name="keywords"/.test(html))
          .map(p => p.name)
      ).toEqual([]);
    });

    it('the 404 page names the site in its title', () => {
      const notFound = readFileSync(join(dist, '404.html'), 'utf8');
      expect(/<title>([^<]*)<\/title>/.exec(notFound)?.[1]).toBe(
        'Page Not Found | SafeUnfollow.app'
      );
    });
  }
);
