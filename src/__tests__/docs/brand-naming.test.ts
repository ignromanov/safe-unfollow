import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';
import { parse as parseYAML } from 'yaml';

import { pwaConfig } from '../../../vite/pwa-config';

/**
 * One name everywhere a machine reads the site's name (#380, lumen-cro's names).
 *
 * The entity nodes are pinned in `OrganizationSchema.test.tsx` and kept equal to the Jekyll copy
 * by `jekyll-structured-data.test.ts`. This file covers the surfaces outside JSON-LD: the
 * `og:site_name` of the app shell and of the docs layout, and the PWA manifest. Before #380 they
 * said "Safe Unfollow" while the schema said "SafeUnfollow", two spellings of one entity.
 *
 * It also holds the deletion of `<meta name="keywords">`. Google ignores the tag, Bing has called
 * stuffed keywords a spam signal, and the English block was copied onto /terms and /privacy. A
 * deleted tag comes back by a copied locale file, so the absence is gated, not just made.
 */
const root = resolve(__dirname, '../../..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

const ENTITY_NAME = 'SafeUnfollow.app';

describe('the site name', () => {
  it('is the same string in the app shell, the docs entity and the PWA manifest', () => {
    const shell = /<meta property="og:site_name" content="([^"]*)"/.exec(read('index.html'))?.[1];
    const docs = (parseYAML(read('docs/_config.yml')) as { entity: { name: string } }).entity.name;
    const manifest = pwaConfig.manifest ? pwaConfig.manifest.name : undefined;
    expect({ shell, docs, manifest }).toEqual({
      shell: ENTITY_NAME,
      docs: ENTITY_NAME,
      manifest: ENTITY_NAME,
    });
  });

  it('is emitted by the docs layout from the entity, not typed a second time', () => {
    expect(read('docs/_layouts/default.html')).toContain(
      '<meta property="og:site_name" content="{{ site.entity.name | escape }}">'
    );
  });

  it('gives the home-screen icon a label that fits under it', () => {
    const short = pwaConfig.manifest ? pwaConfig.manifest.short_name : undefined;
    expect(short).toBe('SafeUnfollow');
    expect((short ?? '').length).toBeLessThanOrEqual(12);
  });
});

describe('<meta name="keywords"> is gone', () => {
  it('from the app shell', () => {
    expect(read('index.html')).not.toMatch(/name="keywords"/);
  });

  it('from the injector, which used to fill it per locale', () => {
    expect(read('vite/ssg-meta-injector.ts')).not.toMatch(/keywords/i);
  });

  it('from every locale meta.json, at the top level and under any route', () => {
    const offenders: string[] = [];
    const langs = readdirSync(join(root, 'src/locales')).filter(name =>
      existsSync(join(root, 'src/locales', name, 'meta.json'))
    );
    expect(langs.length).toBeGreaterThan(1);
    for (const lang of langs) {
      const meta = JSON.parse(read(`src/locales/${lang}/meta.json`)) as {
        keywords?: string;
        routes?: Record<string, { keywords?: string }>;
      };
      if ('keywords' in meta) offenders.push(lang);
      for (const [route, values] of Object.entries(meta.routes ?? {})) {
        if ('keywords' in values) offenders.push(`${lang} ${route}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
