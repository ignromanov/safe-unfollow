/** Every docs page as its own chunk. The map stays out of the entry chunk because this module does. */
const documents = import.meta.glob<{ html: string }>('/docs/**/*.md', { import: 'default' });

/**
 * The page component for one markdown article. The text is fetched before the route resolves, so
 * the first client render already holds what was prerendered.
 *
 * dangerouslySetInnerHTML is safe here: the HTML is built from this repository's own markdown
 * (vite/markdown.ts), and no user input reaches it.
 */
export async function loadDocArticle(source: string): Promise<() => JSX.Element> {
  const load = documents[`/docs/${source}`];
  if (!load) throw new Error(`No markdown article at docs/${source}`);
  const { html } = await load();

  return function DocArticle() {
    return <article className="docs-prose" dangerouslySetInnerHTML={{ __html: html }} />;
  };
}
