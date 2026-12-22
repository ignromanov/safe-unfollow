import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { ENGLISH_ONLY_PREFIXES, isEnglishOnlyPath } from '@/config/english-only-paths';
import { INTENT_PAGES } from '@/config/intent-pages';
import { ARTICLES, COMPONENT_ARTICLES, MARKDOWN_ARTICLES } from '@/content/articles';
import { docsPages } from '../../../scripts/docs-paths';

const DOCS_DIR = resolve(__dirname, '../../../docs');

describe('the article registry', () => {
  it('lists every docs page at the address its front matter declares, and no other', () => {
    const onDisk = docsPages(DOCS_DIR).map(({ path, file }) => ({
      path,
      source: file.slice(DOCS_DIR.length + 1),
    }));
    const byPath = (a: { path: string }, b: { path: string }) => a.path.localeCompare(b.path);

    expect(onDisk.length).toBeGreaterThan(0);
    expect(MARKDOWN_ARTICLES.map(({ path, source }) => ({ path, source })).sort(byPath)).toEqual(
      onDisk.sort(byPath)
    );
  });

  it('points every component article at an intent page', () => {
    expect(COMPONENT_ARTICLES.map(a => a.source)).toEqual(INTENT_PAGES.map(p => p.slug));
  });

  it('gives every article its own address', () => {
    expect(new Set(ARTICLES.map(a => a.path)).size).toBe(ARTICLES.length);
  });
});

describe('isEnglishOnlyPath', () => {
  it('covers every article', () => {
    for (const { path } of ARTICLES) expect(isEnglishOnlyPath(path), path).toBe(true);
  });

  it.each(['/docs/a-page-not-written-yet', '/docs/', '/privacy/', '/terms?x=1', '/docs/faq#top'])(
    'covers %s',
    path => {
      expect(isEnglishOnlyPath(path)).toBe(true);
    }
  );

  it.each(['/', '/upload', '/es', '/es/docs', '/docsearch', '/privacy-notes'])(
    'leaves %s alone',
    path => {
      expect(isEnglishOnlyPath(path)).toBe(false);
    }
  );

  it('states no address a prefix already covers', () => {
    for (const prefix of ENGLISH_ONLY_PREFIXES) {
      const others = ENGLISH_ONLY_PREFIXES.filter(p => p !== prefix);
      expect(
        others.some(p => prefix.startsWith(`${p}/`)),
        prefix
      ).toBe(false);
    }
  });
});
