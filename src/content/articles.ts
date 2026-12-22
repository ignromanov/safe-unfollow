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
 *
 * The two lists are separate exports because the entry chunk needs only COMPONENT_ARTICLES, and the
 * markdown list would not fit the entry budget. Runtime modules should not import ARTICLES.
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

export const MARKDOWN_ARTICLES: readonly ArticleEntry[] = [
  { path: '/docs', kind: 'markdown', source: 'index.md' },
  { path: '/docs/accessibility', kind: 'markdown', source: 'accessibility.md' },
  { path: '/docs/compare', kind: 'markdown', source: 'compare/index.md' },
  {
    path: '/docs/compare/vs-followers-app',
    kind: 'markdown',
    source: 'compare/vs-followers-app.md',
  },
  { path: '/docs/compare/vs-followsback', kind: 'markdown', source: 'compare/vs-followsback.md' },
  { path: '/docs/compare/vs-unfollowgram', kind: 'markdown', source: 'compare/vs-unfollowgram.md' },
  { path: '/docs/faq', kind: 'markdown', source: 'faq.md' },
  { path: '/docs/instagram-export', kind: 'markdown', source: 'instagram-export.md' },
  { path: '/docs/is-it-safe', kind: 'markdown', source: 'is-it-safe.md' },
  { path: '/docs/privacy', kind: 'markdown', source: 'privacy.md' },
  { path: '/docs/roadmap', kind: 'markdown', source: 'roadmap.md' },
  { path: '/docs/tech-spec', kind: 'markdown', source: 'tech-spec.md' },
  { path: '/docs/troubleshooting', kind: 'markdown', source: 'troubleshooting.md' },
  { path: '/docs/user-guide', kind: 'markdown', source: 'user-guide.md' },
];

export const ARTICLES: readonly ArticleEntry[] = [...MARKDOWN_ARTICLES, ...COMPONENT_ARTICLES];
