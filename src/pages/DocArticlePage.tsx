import type doc from '*.md';

import { ArticleLayout } from '@/components/ArticleLayout';
import { MARKDOWN_ARTICLES } from '@/content/articles';

/** Every docs page as its own chunk. The map stays out of the entry chunk because this module does. */
const documents = import.meta.glob<typeof doc>('/docs/**/*.md', { import: 'default' });

/**
 * The page component for one markdown article. The text is fetched before the route resolves, so
 * the first client render already holds what was prerendered.
 */
export async function loadDocArticle(source: string): Promise<() => JSX.Element> {
  const load = documents[`/docs/${source}`];
  const entry = MARKDOWN_ARTICLES.find(article => article.source === source);
  if (!load || !entry) throw new Error(`No markdown article at docs/${source}`);
  const { html, attributes } = await load();

  return function DocArticle() {
    return (
      <ArticleLayout
        path={entry.path}
        title={attributes.title}
        lastUpdated={attributes.last_updated}
        html={html}
      />
    );
  };
}
