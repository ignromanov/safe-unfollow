import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

import { expect, it } from 'vitest';
import { describeDist } from '../utils/dist-gate';

import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '../../config/languages';
import { shippedNoindexRoutes } from '../../../scripts/noindex-routes';
import {
  SEARCH_IMAGE_HEIGHT,
  SEARCH_IMAGE_PATH,
  SEARCH_IMAGE_WIDTH,
  SOCIAL_CARD_ALT,
  SOCIAL_CARD_PATH,
} from '../../config/preview-images';

/**
 * What a crawler or link scraper reads about a page's images, from the built artefact.
 * `vite/ssg-meta-injector.ts` writes it and `src/__tests__/vite/ssg-preview-images.test.ts` proves
 * the function; this proves the pages, because they come from a separate pass (the same split
 * `prerendered-robots.test.ts` records).
 *
 * Both images must also be IN `dist/`. A tag naming a file the build dropped is a thumbnail that
 * 404s, and nothing else would notice.
 *
 * `describeDist`: a dist-less local run SKIPS this, which is not a pass; under `EXPECT_DIST` it
 * FAILS instead (GH#159). `dist/` is resolved from this file's repo root, because each worktree
 * has its own.
 */
const root = resolve(__dirname, '../../..');
const dist = join(root, 'dist');
const built = existsSync(dist) && existsSync(join(dist, 'index.html'));
const ORIGIN = 'https://safeunfollow.app';

function walkHtml(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return walkHtml(full);
    return full.endsWith('.html') ? [full] : [];
  });
}

const toPosix = (p: string) => p.split(sep).join('/');

/** Files `public/` ships verbatim never pass through the injector. Derived, not listed. */
function copiedFromPublic(): Set<string> {
  const publicDir = join(root, 'public');
  return existsSync(publicDir)
    ? new Set(walkHtml(publicDir).map(f => toPosix(relative(publicDir, f))))
    : new Set();
}

function prerenderedPages(): string[] {
  const copied = copiedFromPublic();
  return walkHtml(dist)
    .map(f => toPosix(relative(dist, f)))
    .filter(rel => !rel.startsWith('docs/') && !copied.has(rel))
    .sort();
}

function urlPathOf(rel: string): string {
  const withoutExt = rel.replace(/\.html$/, '');
  return withoutExt === 'index' ? '/' : `/${withoutExt}`;
}

function basePathOf(urlPath: string): string {
  const first = urlPath.split('/')[1];
  const isLocale =
    (SUPPORTED_LANGUAGES as readonly string[]).includes(first) &&
    (first as SupportedLanguage) !== 'en';
  return isLocale ? urlPath.slice(`/${first}`.length) || '/' : urlPath;
}

const NOINDEX = shippedNoindexRoutes(root);

/** The 404 page is not a page anyone searches for; it is emitted with the not-found meta. */
const isIndexable = (rel: string) =>
  !NOINDEX.matches(basePathOf(urlPathOf(rel))) && !/(^|\/)404\.html$/.test(rel);

function webPageNodes(html: string): Array<Record<string, any>> {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map(m => JSON.parse(m[1]))
    .flatMap(node => (Array.isArray(node['@graph']) ? node['@graph'] : [node]))
    .filter(node => node['@type'] === 'WebPage');
}

const meta = (html: string, attr: 'property' | 'name', key: string) =>
  new RegExp(`<meta\\s+${attr}="${key}"\\s+content="([^"]*)"`).exec(html)?.[1];

describeDist('prerendered preview images', built, () => {
  it('has indexable pages to judge, and both image files in dist', () => {
    expect(prerenderedPages().filter(isIndexable).length).toBeGreaterThan(0);
    expect(existsSync(join(dist, SOCIAL_CARD_PATH)), SOCIAL_CARD_PATH).toBe(true);
    expect(existsSync(join(dist, SEARCH_IMAGE_PATH)), SEARCH_IMAGE_PATH).toBe(true);
  });

  it('names the versioned card, its alt and the preview directive on every page', () => {
    const wrong = prerenderedPages().flatMap(rel => {
      const html = readFileSync(join(dist, rel), 'utf8');
      const problems: string[] = [];
      if (meta(html, 'property', 'og:image') !== `${ORIGIN}${SOCIAL_CARD_PATH}`) {
        problems.push('og:image');
      }
      if (meta(html, 'name', 'twitter:image') !== `${ORIGIN}${SOCIAL_CARD_PATH}`) {
        problems.push('twitter:image');
      }
      if (meta(html, 'property', 'og:image:alt') !== SOCIAL_CARD_ALT) problems.push('og:image:alt');
      if (html.includes('/og-image.png')) problems.push('old /og-image.png still named');
      const robots = meta(html, 'name', 'robots') ?? '';
      const wantsLarge = !NOINDEX.matches(basePathOf(urlPathOf(rel)));
      if (wantsLarge && !robots.includes('max-image-preview:large')) {
        problems.push(`robots "${robots}"`);
      }
      if (!wantsLarge && robots.includes('max-image-preview')) problems.push(`robots "${robots}"`);
      return problems.length ? [`${rel}: ${problems.join(', ')}`] : [];
    });
    expect(wrong).toEqual([]);
  });

  it('gives every indexable page exactly one WebPage node, pointing at the search image', () => {
    const wrong = prerenderedPages()
      .filter(isIndexable)
      .flatMap(rel => {
        const html = readFileSync(join(dist, rel), 'utf8');
        // An intent page also renders its own WebPage node from React, under the same @id. They
        // join, so judge by id: every node with this page's id must name the same search image
        // if it names one, and the injector's must be there.
        const nodes = webPageNodes(html);
        const withImage = nodes.filter(n => n.primaryImageOfPage);
        const image = withImage[0]?.primaryImageOfPage;
        const ok =
          withImage.length === 1 &&
          image.url === `${ORIGIN}${SEARCH_IMAGE_PATH}` &&
          image.width === SEARCH_IMAGE_WIDTH &&
          image.height === SEARCH_IMAGE_HEIGHT &&
          new Set(nodes.map(n => n['@id'])).size === 1;
        return ok
          ? []
          : [`${rel}: ${nodes.length} WebPage node(s), ${withImage.length} with an image`];
      });
    expect(wrong).toEqual([]);
  });

  it('gives the 404 page no WebPage node', () => {
    const notFound = prerenderedPages().filter(rel => /(^|\/)404\.html$/.test(rel));
    expect(notFound.length).toBeGreaterThan(0);
    for (const rel of notFound) {
      expect(webPageNodes(readFileSync(join(dist, rel), 'utf8')), rel).toEqual([]);
    }
  });

  it('keeps the guide screenshots out of the home page JSON-LD', () => {
    const html = readFileSync(join(dist, 'index.html'), 'utf8');
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    expect(blocks.length).toBeGreaterThan(0);
    for (const [, json] of blocks) expect(json).not.toContain('-600w-poster.jpg');
  });
});
