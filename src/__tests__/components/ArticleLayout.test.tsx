import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ArticleLayout } from '@/components/ArticleLayout';
import { ARTICLES, MARKDOWN_ARTICLES } from '@/content/articles';
import { relatedArticles } from '@/content/related-articles';
import { renderWithRouter } from '@/__tests__/test-utils';

vi.mock('@/components/ads/AdSlot', () => ({ AdSlot: () => <div data-testid="ad-unit" /> }));

const show = (path: string) =>
  renderWithRouter(
    <ArticleLayout path={path} title="A title" lastUpdated="2026-12-20" html="<h1>Text</h1>" />,
    { initialEntries: [path] }
  );

describe('ArticleLayout', () => {
  it('links the sections above a nested article', () => {
    show('/docs/compare/vs-followsback');
    const trail = within(screen.getByRole('navigation', { name: 'Breadcrumb' }));
    expect(trail.getAllByRole('link').map(a => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Docs', '/docs'],
      ['Compare', '/docs/compare'],
    ]);
  });

  it('has no breadcrumb and no related list on the docs index', () => {
    show('/docs');
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('dates the article in UTC, whatever the reader’s time zone', () => {
    show('/docs/faq');
    const date = screen.getByText('December 20, 2026');
    expect(date).toHaveAttribute('datetime', '2026-12-20');
  });

  it('ends with the way to the upload page and further reading', () => {
    show('/docs/faq');
    expect(screen.getByRole('link', { name: 'Upload your export' })).toHaveAttribute(
      'href',
      '/upload'
    );
    expect(
      within(screen.getByRole('navigation', { name: 'Read next' })).getAllByRole('link')
    ).toHaveLength(3);
  });

  it.each([
    ['/docs/faq', 'No ZIP yet? See how to get it', '/upload?guide=1'],
    ['/docs/instagram-export', 'No ZIP yet? Try it with sample data', '/sample'],
  ])('offers a reader of %s with no ZIP another step', (path, name, href) => {
    show(path);
    expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
  });

  it('mounts no ad unit (velum-cdpo, 2026-12-22)', () => {
    show('/docs/faq');
    expect(screen.queryByTestId('ad-unit')).toBeNull();
  });

  it('names the tab, and gives the name back when the reader leaves', () => {
    document.title = 'Before';
    const { unmount } = show('/docs/faq');
    expect(document.title).toBe('A title');
    unmount();
    expect(document.title).toBe('Before');
  });
});

describe('links between articles', () => {
  const known = new Set(ARTICLES.map(article => article.path));

  it.each(MARKDOWN_ARTICLES.map(a => a.path).filter(path => path !== '/docs'))(
    '%s suggests two or three other articles',
    path => {
      const related = relatedArticles(path);
      expect([2, 3]).toContain(related.length);
      expect(related.filter(to => !known.has(to.path) || to.path === path)).toEqual([]);
      expect(related.filter(to => !to.label)).toEqual([]);
    }
  );

  it('the docs index links every article', () => {
    const index = readFileSync(resolve(process.cwd(), 'docs/index.md'), 'utf-8');
    const missing = [...known].filter(path => path !== '/docs' && !index.includes(`](${path})`));
    expect(missing).toEqual([]);
  });
});
