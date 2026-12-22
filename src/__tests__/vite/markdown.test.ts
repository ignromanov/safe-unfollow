import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { docsPaths } from '../../../scripts/docs-paths';
import { headingId, markdownPlugin, renderMarkdown } from '../../../vite/markdown';
import liveHeadingIds from './fixtures/docs-heading-ids.json';

const DOCS_DIR = resolve(__dirname, '../../../docs');

/** The heading ids production served on 2026-12-22, by page. Published links point at them. */
const LIVE: Record<string, string[]> = liveHeadingIds;

function sourceOf(path: string): string {
  const name = path.replace(/^\/docs\/?/, '');
  if (name === '') return 'index.md';
  return name === 'compare' ? 'compare/index.md' : `${name}.md`;
}

function render(path: string) {
  const file = sourceOf(path);
  return renderMarkdown(readFileSync(resolve(DOCS_DIR, file), 'utf-8'), file);
}

function parse(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

const page = (body: string): string => `---\ntitle: T\nlast_updated: 2026-12-01\n---\n${body}`;

describe('markdown articles', () => {
  it('has live ids for pages that still exist', () => {
    const paths = docsPaths(DOCS_DIR);
    expect(Object.keys(LIVE).filter(path => !paths.includes(path))).toEqual([]);
  });

  // A subset check, so a new heading needs no fixture edit while a changed or lost id fails.
  it.each(Object.keys(LIVE))('keeps every heading link of %s', path => {
    const ids = Array.from(
      parse(render(path).html).querySelectorAll('h1,h2,h3,h4,h5,h6'),
      h => h.id
    );
    expect(LIVE[path]!.length).toBeGreaterThan(0);
    expect(LIVE[path]!.filter(id => !ids.includes(id))).toEqual([]);
  });

  it.each(docsPaths(DOCS_DIR))('leaves no template or attribute syntax in %s', path => {
    const { html, attributes } = render(path);
    expect(parse(html).body.textContent).not.toMatch(/\{%|\{\{|\{:/);
    expect(attributes.last_updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('renders the tech-spec tables that Jekyll published as raw text', () => {
    const doc = parse(render('/docs/tech-spec').html);
    const headers = Array.from(
      doc.querySelectorAll('table'),
      t => t.querySelector('th')?.textContent
    );
    expect(headers).toContain('Technology');
    expect(doc.body.textContent).not.toMatch(/\|\s*[-—–]{2,}/);
  });

  it('lets a wide table and a code block scroll by keyboard', () => {
    const doc = parse(
      renderMarkdown(page('| A |\n|---|\n| b |\n\n```json\n{}\n```\n'), 'a.md').html
    );
    expect(doc.querySelector('.table-scroll[tabindex="0"] > table td')?.textContent).toBe('b');
    expect(doc.querySelector('pre[tabindex="0"] > code')?.textContent).toBe('{}\n');
  });

  it('carries image attributes through', () => {
    const img = parse(render('/docs/user-guide').html).querySelector('img')!;
    expect(img.getAttribute('width')).toBe('1024');
    expect(img.getAttribute('loading')).toBe('lazy');
  });

  it('turns the FAQ include into an attribute', () => {
    expect(render('/docs/faq').attributes.faq_schema).toBe('faq-page-schema');
    expect(render('/docs/is-it-safe').attributes.faq_schema).toBe('faq-schema');
    expect(render('/docs').attributes.faq_schema).toBeUndefined();
  });

  it('refuses Liquid it does not know, and a file with no front matter', () => {
    expect(() => renderMarkdown(page('{% include other.html %}'), 'a.md')).toThrow(/Liquid/);
    expect(() => renderMarkdown(page('{{ site.url }}'), 'a.md')).toThrow(/Liquid/);
    expect(() => renderMarkdown('# Hello', 'a.md')).toThrow(/front matter/);
  });

  it('numbers a repeated heading the way kramdown does', () => {
    const { html } = renderMarkdown(page('## Same\n\n## Same\n'), 'a.md');
    expect(Array.from(parse(html).querySelectorAll('h2'), h => h.id)).toEqual(['same', 'same-1']);
  });

  it('keeps leading digits in a heading id', () => {
    expect(headingId('1. Project Overview')).toBe('1-project-overview');
  });
});

describe('markdownPlugin', () => {
  const transform = markdownPlugin().transform as (code: string, id: string) => unknown;

  it('compiles an .md import and leaves other requests to Vite', () => {
    const result = transform(page('# Hi'), '/docs/a.md') as { code: string };
    const compiled = JSON.parse(result.code.replace(/^export default |;$/g, ''));
    expect(compiled.attributes.last_updated).toBe('2026-12-01');
    expect(compiled.html).toContain('<h1 id="hi">Hi</h1>');

    expect(transform('# Hi', '/docs/a.md?raw')).toBeNull();
    expect(transform('x', '/src/a.ts')).toBeNull();
  });
});
