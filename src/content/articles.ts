/**
 * The registry of articles: every content page that exists in English only and is written to be
 * read, whichever way it is built.
 *
 * - `markdown`: a docs page. `source` is its file relative to the docs root (`docs/` today).
 * - `component`: an intent landing page. `source` is its `IntentPageConfig.slug`, which is also
 *   the analytics id (`?from=`). The address may move; the slug may not.
 *
 * IMPORTANT: no `@/` imports. scripts/generate-sitemap.ts reaches this file under tsx, outside
 * Vite, where the alias does not resolve.
 */
import { INTENT_PATHS } from '../config/intent-pages';

export type ArticleKind = 'markdown' | 'component';

export interface ArticleEntry {
  path: string;
  kind: ArticleKind;
  source: string;
}

/** A path at or below one of these is an article, and so English-only. */
export const CONTENT_PREFIXES: readonly string[] = ['/docs'];

export const COMPONENT_ARTICLES: readonly ArticleEntry[] = INTENT_PATHS.map(path => ({
  path,
  kind: 'component',
  source: path.slice(1),
}));

/**
 * The docs pages, as file names under `docs/` without `.md`. The route table puts this list in the
 * entry chunk, whose size is capped (`perf:budget`), so the address is derived and not written.
 */
const DOCS_FILES = [
  'index',
  'accessibility',
  'compare/index',
  'compare/vs-followers-app',
  'compare/vs-followsback',
  'compare/vs-unfollowgram',
  'faq',
  'instagram-export',
  'is-it-safe',
  'privacy',
  'roadmap',
  'tech-spec',
  'troubleshooting',
  'user-guide',
];

export const MARKDOWN_ARTICLES: readonly ArticleEntry[] = DOCS_FILES.map(name => ({
  path: `/docs/${name}`.replace(/\/index$/, ''),
  kind: 'markdown',
  source: `${name}.md`,
}));

export const ARTICLES: readonly ArticleEntry[] = [...MARKDOWN_ARTICLES, ...COMPONENT_ARTICLES];
