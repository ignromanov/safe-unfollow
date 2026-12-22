import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { expect, it } from 'vitest';

import { MARKDOWN_ARTICLES } from '../../content/articles';
import { renderMarkdown } from '../../../vite/markdown';
import { describeDist } from '../utils/dist-gate';

const root = resolve(__dirname, '../../..');
const dist = join(root, 'dist');
const built = existsSync(join(dist, 'index.html'));

const read = (path: string): string => readFileSync(join(dist, `${path.slice(1)}.html`), 'utf-8');
const text = (html: string): string =>
  new DOMParser().parseFromString(html, 'text/html').body.textContent.replace(/\s+/g, ' ').trim();

describeDist('the docs are prerendered', built, () => {
  it.each(MARKDOWN_ARTICLES.map(a => [a.path, a.source]))(
    '%s holds its whole text',
    (path, source) => {
      const doc = new DOMParser().parseFromString(read(path), 'text/html');
      const article = doc.querySelector('article.docs-prose');
      const { html } = renderMarkdown(readFileSync(join(root, 'docs', source), 'utf-8'), source);

      expect(text(html).length).toBeGreaterThan(200);
      expect(text(article?.innerHTML ?? '')).toBe(text(html));
    }
  );

  it('keeps the article text out of the entry chunk', () => {
    const entry = /src="\/(assets\/app-[^"]+\.js)"/.exec(read('/docs/faq'))![1]!;
    expect(readFileSync(join(dist, entry), 'utf-8')).not.toContain('docs-prose');
  });
});
