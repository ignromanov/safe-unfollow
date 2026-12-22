import MarkdownIt from 'markdown-it';
import anchor from 'markdown-it-anchor';
import attrs from 'markdown-it-attrs';
import type { Plugin } from 'vite';
import { parse as parseYaml } from 'yaml';

/**
 * Markdown articles, rendered at build time to the HTML that Jekyll (kramdown, GFM input) serves
 * for them today. `import doc from '…/faq.md'` gives `{ html, attributes }`; no markdown parser
 * reaches the browser.
 */

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/;

/**
 * The FAQ structured data, still written as a Jekyll include while Jekyll builds these files. It
 * becomes the `faq_schema` attribute here, and the line itself goes when Jekyll does.
 */
const FAQ_INCLUDE = /^\{% include (faq-schema|faq-page-schema)\.html %\}$/m;

/** kramdown's GFM heading id. Published links point at these, so leading digits stay. */
export function headingId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- \t]/gu, '')
    .replace(/[ \t]/g, '-');
}

const markdown = new MarkdownIt({ html: true, typographer: true, quotes: '“”‘’' })
  .use(attrs, { leftDelimiter: '{:', rightDelimiter: '}' })
  .use(anchor, { slugify: headingId, tabIndex: false });

export interface RenderedMarkdown {
  html: string;
  attributes: Record<string, unknown>;
}

export function renderMarkdown(source: string, file: string): RenderedMarkdown {
  const frontMatter = FRONT_MATTER.exec(source);
  if (!frontMatter) throw new Error(`markdown: ${file} has no front matter`);

  // YAML 1.2 has no date type, so `last_updated: 2026-12-01` stays the string that was written.
  const attributes = parseYaml(frontMatter[1]!) as Record<string, unknown>;

  let body = source.slice(frontMatter[0].length);
  const include = FAQ_INCLUDE.exec(body);
  if (include) {
    attributes.faq_schema = include[1];
    body = body.replace(FAQ_INCLUDE, '');
  }
  if (/\{%|\{\{/.test(body)) {
    throw new Error(`markdown: ${file} contains Liquid, which would be published as text`);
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
