import type { RouteRecord } from 'vite-react-ssg';
import { Layout } from '@/components/Layout';
import { RouteErrorPage } from '@/components/RouteErrorPage';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@/locales';
import { INTENT_PAGES } from '@/config/intent-pages';
import { MARKDOWN_ARTICLES } from '@/content/articles';

// Static: the landing page is the primary entry route, so keeping it in the entry chunk avoids
// splitting its shared icons/Hero into micro-chunks and lets `/` hydrate from just two JS files
// (`app-*.js` + `locale-<lang>-*.js`).
import HomePage from './pages/HomePage';

/**
 * Route chunks. Every secondary page loads lazily so visitors on `/` never download the upload
 * pipeline, IndexedDB/FastBitSet, intent prose, legal copy, or results virtualizer.
 *
 * This does NOT reintroduce a module waterfall on direct loads: vite-react-ssg's `remix` router
 * mode emits a `<link rel="modulepreload">` for every route chunk rendered during prerendering,
 * so the matched page chunk downloads in parallel with the entry and resolves before hydration.
 * `src/__tests__/build/results-out-of-entry.test.ts` asserts those preloads on the built dist/.
 *
 * There is deliberately no prefetch of `/results` from `/upload`. Starting one when the parse
 * starts would save one chunk fetch after a parse that takes seconds. The cost: a chunk that
 * 404s after a deploy fires `vite:preloadError`, and `installStaleChunkRecovery` answers that
 * with a reload. The reload would land mid-parse and throw away the reader's file. Fetched on
 * navigation instead, the same 404 arrives after the accounts are already in IndexedDB.
 */
const loadUploadPage = () => import('./pages/UploadPage');
const loadResultsPage = () => import('./pages/ResultsPage');
const loadSamplePage = () => import('./pages/SamplePage');
const loadCleanupPage = () => import('./pages/CleanupPage');
const loadNotFoundPage = () => import('./pages/NotFoundPage');
const loadPrivacyPage = () => import('./pages/PrivacyPage');
const loadTermsPage = () => import('./pages/TermsPage');
const loadIntentPageModule = () => import('./pages/IntentPage');
const loadDocArticlePageModule = () => import('./pages/DocArticlePage');

/**
 * Factory for page children — each parent route needs its own object references
 * to avoid React Router route ID collisions (IDs are derived from object identity).
 */
function createPageChildren(): RouteRecord[] {
  return [
    { index: true, element: <HomePage /> },
    { path: 'upload', lazy: loadUploadPage },
    { path: 'results', lazy: loadResultsPage },
    { path: 'cleanup', lazy: loadCleanupPage },
    { path: 'sample', lazy: loadSamplePage },
    { path: '404', lazy: loadNotFoundPage },
    { path: '*', lazy: loadNotFoundPage },
  ];
}

/**
 * The legal pages, English only since v1.7.0 (plan 2026-11-09-seo-aeo-geo, task 08a).
 *
 * The policy and terms are hard-coded English, so the nine locale copies told engines a
 * translation exists when it does not. `/xx/privacy` and `/xx/terms` are 308s to these pages in
 * public/_redirects; a route under a locale would answer that navigation client-side and the
 * redirect would never be requested. Paths: src/config/legal-pages.ts.
 */
function createLegalPageChildren(): RouteRecord[] {
  return [
    { path: 'privacy', lazy: loadPrivacyPage },
    { path: 'terms', lazy: loadTermsPage },
  ];
}

/**
 * The intent landing pages, English only.
 *
 * Deliberately NOT part of createPageChildren(): that factory is called once for `/` and once
 * for each of the nine other languages (:74-80), so anything inside it ships in ten locales.
 * These pages exist in English and nowhere else, which is the operator's scope ruling for the
 * pSEO stream — see .claude/plans/2026-09-05-filter-and-intent-pages/00-INDEX.md.
 *
 * A request for /ru/who-doesnt-follow-me-back therefore falls to that language's `*` route and
 * renders NotFoundPage. That is intended: nothing links there, and after this task nothing
 * advertises it either.
 */
function createIntentPageChildren(): RouteRecord[] {
  return INTENT_PAGES.map(page => ({
    path: page.slug,
    lazy: async () => {
      const { Component: IntentPage } = await loadIntentPageModule();
      return { Component: () => <IntentPage page={page} /> };
    },
  }));
}

/** The docs, English only like the intent pages. One route each, so each one is prerendered. */
function createDocsPageChildren(): RouteRecord[] {
  return MARKDOWN_ARTICLES.map(({ path, source }) => ({
    path: path.slice(1),
    lazy: async () => {
      const { loadDocArticle } = await loadDocArticlePageModule();
      return { Component: await loadDocArticle(source) };
    },
  }));
}

/**
 * Route definitions for SSG prerendering
 *
 * Structure (5 prerendered routes per language):
 * - / (hero)
 * - /upload (file upload, and the export guide it opens as a dialog)
 * - /results
 * - /sample
 * - /404
 * plus, in English only, /privacy, /terms, the intent pages and the docs.
 *
 * The `*` catch-all is stripped by vite-react-ssg (it skips any path containing
 * ':' or '*'). The prerendered count is not restated here: count the HTML under dist/.
 *
 * Nine more used to be `/wizard` and `/wizard/step/1..8`, prerendered per
 * language by an `includedRoutes` hook — 90 of the sitemap's 163 entries, 80 of
 * them canonicalized away to a single page. The guide is a dialog on /upload
 * now (GH#102) and those addresses are permanent redirects in public/_redirects. The guide's own
 * deep links are `?guide=1` and `?step=N`, which are query strings:
 * vite-react-ssg prerenders paths, so they add no route here and no sitemap
 * entry.
 *
 * /results IS prerendered, despite needing user data: it is a static child route,
 * so nothing excludes it and dist/<lang>/results.html ships for all 10 languages.
 * What it contains is the Hero fallback, because useInstagramData() has no data
 * during SSG (IndexedDB is browser-only). Treat that HTML as SSG-visible surface —
 * meta tags and hydration safety apply to it. See GH#44.
 *
 * Each route also has language variants:
 * - /es, /es/upload, /es/results, etc.
 * - /ru, /ru/upload, /ru/results, etc.
 */
export const routes: RouteRecord[] = [
  {
    path: '/',
    element: <Layout />,
    errorElement: <RouteErrorPage />,
    entry: 'src/components/Layout.tsx',
    children: [
      ...createIntentPageChildren(),
      ...createLegalPageChildren(),
      ...createDocsPageChildren(),
      ...createPageChildren(),
    ],
  },
  // Language-prefixed routes (es, ru, de, etc.)
  ...SUPPORTED_LANGUAGES.filter(lang => lang !== 'en').map((lang): RouteRecord => ({
    path: `/${lang}`,
    element: <Layout lang={lang} />,
    errorElement: <RouteErrorPage />,
    entry: 'src/components/Layout.tsx',
    children: createPageChildren(),
  })),
];

export type { SupportedLanguage };
