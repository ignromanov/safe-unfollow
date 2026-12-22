import MarkdownIt from 'markdown-it';
import anchor from 'markdown-it-anchor';
import attrs from 'markdown-it-attrs';
import type { Plugin } from 'vite';
import { parse as parseYaml } from 'yaml';

/**
 * Markdown articles, rendered at build time: `import doc from '…/faq.md'` gives
 * `{ html, attributes }`, so no markdown parser reaches the browser.
 */

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/;

/** GitHub's heading id. Published links point at these, so leading digits stay. */
export function headingId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- \t]/gu, '')
    .replace(/[ \t]/g, '-');
}

const markdown = new MarkdownIt({ html: true, typographer: true, quotes: '“”‘’' })
  .use(attrs, { leftDelimiter: '{:', rightDelimiter: '}' })
  .use(anchor, { slugify: headingId, tabIndex: false });

// A wide table or code block scrolls inside itself, not the page, and a scroller needs keyboard
// access. The table keeps its own `display`, so screen readers still read it as a table.
markdown.renderer.rules.table_open = () =>
  '<div class="table-scroll" role="group" aria-label="Table" tabindex="0"><table>\n';
markdown.renderer.rules.table_close = () => '</table></div>\n';
const fence = markdown.renderer.rules.fence!;
markdown.renderer.rules.fence = (...args) => fence(...args).replace(/^<pre/, '<pre tabindex="0"');

export interface RenderedMarkdown {
  html: string;
  attributes: Record<string, unknown>;
}

export function renderMarkdown(source: string, file: string): RenderedMarkdown {
  const frontMatter = FRONT_MATTER.exec(source);
  if (!frontMatter) throw new Error(`markdown: ${file} has no front matter`);

  // YAML 1.2 has no date type, so `last_updated: 2026-12-01` stays the string that was written.
  const attributes = parseYaml(frontMatter[1]!) as Record<string, unknown>;

  const body = source.slice(frontMatter[0].length);
  if (/\{%|\{\{/.test(body)) {
    throw new Error(`markdown: ${file} contains template syntax, which would be published as text`);
  }

  return { html: markdown.render(body), attributes };
}

export function markdownPlugin(): Plugin {
  return {
    name: 'markdown-articles',
    enforce: 'pre',
    transform(code, id) {
      // `?raw` and the like keep Vite's own meaning.
      if (!id.endsWith('.md')) return null;
      return { code: `export default ${JSON.stringify(renderMarkdown(code, id))};`, map: null };
    },
  };
}
