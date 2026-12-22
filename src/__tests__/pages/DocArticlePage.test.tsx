import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithRouter } from '@/__tests__/test-utils';
import { MARKDOWN_ARTICLES } from '@/content/articles';
import { loadDocArticle } from '@/pages/DocArticlePage';
import { routes } from '@/routes';

describe('DocArticlePage', () => {
  it('shows the text of the article it was asked for', async () => {
    const Faq = await loadDocArticle('faq.md');
    renderWithRouter(<Faq />, { initialEntries: ['/docs/faq'] });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/FAQ|Questions/i);
    expect(screen.getByRole('article')).not.toHaveTextContent('last_updated');
  });

  it('fails on an article that has no file, instead of showing an empty page', async () => {
    await expect(loadDocArticle('no-such-page.md')).rejects.toThrow(/no-such-page/);
  });
});

describe('docs routes', () => {
  const childPaths = (path: string) =>
    routes.find(route => route.path === path)!.children!.map(child => child.path);

  it('exist once, on the English root', () => {
    const docs = MARKDOWN_ARTICLES.map(article => article.path.slice(1));
    expect(childPaths('/').filter(path => path?.startsWith('docs'))).toEqual(docs);
    expect(childPaths('/es').filter(path => path?.startsWith('docs'))).toEqual([]);
  });
});
