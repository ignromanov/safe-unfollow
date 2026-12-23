import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { expect, it } from 'vitest';

import { MARKDOWN_ARTICLES } from '../../content/articles';
import { renderMarkdown } from '../../../vite/markdown';
import { describeDist } from '../utils/dist-gate';

/** What a search engine reads in the head of a docs page, from the built HTML. */
const root = resolve(__dirname, '../../..');
const dist = join(root, 'dist');
const built = existsSync(join(dist, 'index.html'));
const ORIGIN = 'https://safeunfollow.app';

type Node = Record<string, any>;

function load(path: string, source: string) {
  const html = readFileSync(join(dist, `${path.slice(1)}.html`), 'utf-8');
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const nodes = [...doc.querySelectorAll('script[type="application/ld+json"]')]
    .map(script => JSON.parse(script.textContent ?? '') as Node)
    .flatMap(block => (block['@graph'] as Node[] | undefined) ?? [block]);
  return {
    doc,
    types: nodes.map(node => node['@type'] as string),
    ofType: (type: string) => nodes.filter(node => node['@type'] === type),
    meta: (key: string) =>
      [...doc.querySelectorAll(`meta[name="${key}"], meta[property="${key}"]`)].map(tag =>
        tag.getAttribute('content')
      ),
    front: renderMarkdown(readFileSync(join(root, 'docs', source), 'utf-8'), source)
      .attributes as Record<string, string>,
  };
}

const PAGES = MARKDOWN_ARTICLES.map(({ path, source }) => [path, source] as const);

describeDist('docs heads', built, () => {
  it.each(PAGES)('%s says its own title, description and address', (path, source) => {
    const { doc, meta, front } = load(path, source);
    expect(doc.title).toBe(front.title);
    for (const key of ['og:title', 'twitter:title']) expect(meta(key), key).toEqual([front.title]);
    for (const key of ['description', 'og:description', 'twitter:description']) {
      expect(meta(key), key).toEqual([front.description]);
    }
    expect(meta('og:url')).toEqual([ORIGIN + path]);
    expect(meta('twitter:card')).toEqual(['summary_large_image']);
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(ORIGIN + path);
  });

  it.each(PAGES)('%s carries one of each entity node', (path, source) => {
    const { ofType, front } = load(path, source);
    for (const type of ['WebPage', 'WebSite', 'Organization', 'Person']) {
      expect(ofType(type), type).toHaveLength(1);
    }
    expect(ofType('WebPage')[0]).toMatchObject({
      '@id': ORIGIN + path,
      name: front.title,
      description: front.description,
      dateModified: front.last_updated,
    });
  });

  it.each(PAGES)('%s carries no other kind of node', (path, source) => {
    // HowTo, TechArticle and speakable were weighed for the docs and left out on purpose.
    const allowed = ['WebPage', 'WebSite', 'Organization', 'Person', 'BreadcrumbList', 'FAQPage'];
    expect(load(path, source).types.filter(type => !allowed.includes(type))).toEqual([]);
  });

  it.each(PAGES)('%s names its place in the docs', (path, source) => {
    const { ofType, front } = load(path, source);
    const lists = ofType('BreadcrumbList');
    if (path === '/docs') return expect(lists).toEqual([]);

    const items = lists[0]!.itemListElement as Node[];
    expect(lists).toHaveLength(1);
    expect(items.map(item => item.position)).toEqual(items.map((_, i) => i + 1));
    expect(items[0]).toMatchObject({ name: 'Docs', item: `${ORIGIN}/docs` });
    expect(items.at(-1)).toEqual({
      '@type': 'ListItem',
      position: path.split('/').length - 1,
      name: front.title,
    });
  });

  it('publishes each FAQ once, on the page that shows it', () => {
    const counts = Object.fromEntries(
      PAGES.map(([path, source]) => [path, load(path, source).ofType('FAQPage').length])
    );
    const withFaq = Object.keys(counts).filter(path => counts[path] !== 0);
    expect(withFaq.sort()).toEqual([
      '/docs/compare/vs-followsback',
      '/docs/faq',
      '/docs/is-it-safe',
    ]);
    expect(withFaq.map(path => counts[path])).toEqual([1, 1, 1]);
  });
});
