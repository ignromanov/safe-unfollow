import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { injectLocalizedMeta } from '../../../vite/ssg-meta-injector';
import {
  SEARCH_IMAGE_HEIGHT,
  SEARCH_IMAGE_PATH,
  SEARCH_IMAGE_WIDTH,
  SOCIAL_CARD_ALT,
  SOCIAL_CARD_HEIGHT,
  SOCIAL_CARD_PATH,
  SOCIAL_CARD_WIDTH,
} from '../../config/preview-images';
import { WEBSITE_ID } from '../../config/entity';

/**
 * What a crawler and a link scraper read about a page's images, from the injector's own output.
 * Same throwaway-root arrangement as `build/intent-pages.test.ts`: no `dist/`, always runs.
 * `public/_headers` is copied, not invented, because it decides which routes are noindex.
 */
const root = mkdtempSync(join(tmpdir(), 'preview-images-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

for (const lang of ['en', 'id', 'de']) {
  mkdirSync(join(root, 'src', 'locales', lang), { recursive: true });
  writeFileSync(
    join(root, 'src', 'locales', lang, 'meta.json'),
    JSON.stringify(
      lang === 'de'
        ? { description: 'D', ogTitle: 'T', keywords: 'k' }
        : { title: `T ${lang}`, description: 'D', ogTitle: 'T', keywords: 'k' }
    )
  );
}
mkdirSync(join(root, 'public'), { recursive: true });
writeFileSync(
  join(root, 'public', '_headers'),
  readFileSync(join(process.cwd(), 'public', '_headers'), 'utf8')
);
mkdirSync(join(root, 'dist', '.vite'), { recursive: true });
writeFileSync(
  join(root, 'dist', '.vite', 'manifest.json'),
  JSON.stringify({
    '_locale-en-x.js': { file: 'assets/locale-en-x.js' },
    '_locale-id-x.js': { file: 'assets/locale-id-x.js' },
    '_locale-de-x.js': { file: 'assets/locale-de-x.js' },
  })
);

/** The shell as index.html ships it, down to the tags the injector rewrites. */
const SHELL =
  '<!doctype html><html lang="en"><head><title>x</title>' +
  '<meta name="robots" content="index, follow" />' +
  '<meta property="og:image" content="https://safeunfollow.app/og-image.png" />' +
  '<meta property="og:image:width" content="1" /><meta property="og:image:height" content="1" />' +
  '<meta name="twitter:image" content="https://safeunfollow.app/og-image.png" />' +
  '</head><body></body></html>';

const ORIGIN = 'https://safeunfollow.app';
const render = (route: string) => injectLocalizedMeta(route, SHELL, root);
const count = (html: string, needle: string) => html.split(needle).length - 1;

function webPageNodes(html: string): Array<Record<string, any>> {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map(m => JSON.parse(m[1]))
    .filter(node => node['@type'] === 'WebPage');
}

describe('social card tags', () => {
  it.each(['/', '/upload', '/id', '/id/upload'])(
    '%s names the versioned card once',
    async route => {
      const html = await render(route);
      expect(html).toContain(`<meta property="og:image" content="${ORIGIN}${SOCIAL_CARD_PATH}"`);
      expect(html).toContain(`<meta name="twitter:image" content="${ORIGIN}${SOCIAL_CARD_PATH}"`);
      expect(html).not.toContain('/og-image.png');
      expect(count(html, 'property="og:image"')).toBe(1);
    }
  );

  it('declares the card size the file really has', async () => {
    const html = await render('/');
    expect(html).toContain(`<meta property="og:image:width" content="${SOCIAL_CARD_WIDTH}"`);
    expect(html).toContain(`<meta property="og:image:height" content="${SOCIAL_CARD_HEIGHT}"`);
  });

  it('writes one English alt for the card on every route, in og and twitter', async () => {
    for (const route of ['/', '/id', '/upload']) {
      const html = await render(route);
      expect(count(html, 'property="og:image:alt"'), route).toBe(1);
      expect(count(html, 'name="twitter:image:alt"'), route).toBe(1);
      expect(html).toContain(`<meta property="og:image:alt" content="${SOCIAL_CARD_ALT}"`);
    }
  });
});

describe('robots meta carries max-image-preview:large on indexable pages only', () => {
  const content = (html: string) => /<meta name="robots" content="([^"]*)"/.exec(html)?.[1];

  it('indexable', async () => {
    expect(content(await render('/'))).toBe('index, follow, max-image-preview:large');
    expect(content(await render('/id/upload'))).toBe('index, follow, max-image-preview:large');
  });

  it('noindex stays exactly as it was', async () => {
    expect(content(await render('/results'))).toBe('noindex, follow');
    expect(content(await render('/id/sample'))).toBe('noindex, follow');
  });
});

describe('WebPage node with primaryImageOfPage', () => {
  it('names the page, its language, the site and the search image', async () => {
    const [page, ...rest] = webPageNodes(await render('/id/upload'));
    expect(rest).toEqual([]);
    expect(page['@id']).toBe(`${ORIGIN}/id/upload#webpage`);
    expect(page.url).toBe(`${ORIGIN}/id/upload`);
    expect(page.inLanguage).toBe('id');
    expect(page.isPartOf).toEqual({ '@id': WEBSITE_ID });
    expect(page.primaryImageOfPage).toEqual({
      '@type': 'ImageObject',
      url: `${ORIGIN}${SEARCH_IMAGE_PATH}`,
      width: SEARCH_IMAGE_WIDTH,
      height: SEARCH_IMAGE_HEIGHT,
    });
  });

  it('uses the root URL as the id of the home page', async () => {
    const [page] = webPageNodes(await render('/'));
    expect(page['@id']).toBe(`${ORIGIN}/#webpage`);
  });

  it('is absent from a noindex page, which has no thumbnail to steer', async () => {
    expect(webPageNodes(await render('/results'))).toEqual([]);
  });

  it('fails the build for a landing page with no title, naming the route and language', async () => {
    await expect(render('/de/upload')).rejects.toThrow(/\/de\/upload.*lang de.*no meta title/);
  });

  it('does not need a title where it writes no node (noindex page)', async () => {
    await expect(render('/de/results')).resolves.toContain('noindex');
  });

  it('sits in <head>, outside the React root', async () => {
    const html = await render('/');
    const head = html.slice(0, html.indexOf('</head>'));
    expect(head).toContain('"@type":"WebPage"');
  });
});
