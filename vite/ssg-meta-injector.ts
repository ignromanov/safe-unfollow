import fs from 'fs';
import path from 'path';
import {
  SUPPORTED_LANGUAGES,
  LOCALE_CODES,
  RTL_LANGUAGES,
  getLocaleCode,
  createLanguagePrefixRegex,
  type SupportedLanguage,
} from '../src/config/languages.js';
import { isEnglishOnlyPath } from '../src/config/english-only-paths.js';
import { articleTrail } from '../src/content/article-trail.js';
import { MARKDOWN_ARTICLES } from '../src/content/articles.js';
import { renderMarkdown } from './markdown.js';
import { shippedNoindexRoutes, type NoindexRoutes } from '../scripts/noindex-routes.js';
import { WEBSITE_ID } from '../src/config/entity.js';
import {
  SEARCH_IMAGE_HEIGHT,
  SEARCH_IMAGE_PATH,
  SEARCH_IMAGE_WIDTH,
  SOCIAL_CARD_ALT,
  SOCIAL_CARD_HEIGHT,
  SOCIAL_CARD_PATH,
  SOCIAL_CARD_WIDTH,
} from '../src/config/preview-images.js';

const BASE_URL = 'https://safeunfollow.app';

/**
 * The only font subsets that belong on the critical path. index.html preloads exactly
 * these two by hand; everything else is a unicode-range subset the browser fetches from
 * the characters actually on the page.
 */
const CRITICAL_FONT_SUBSET = /-latin-wght-normal-/;

/**
 * Strip the font preloads vite-react-ssg injects for the whole asset graph.
 *
 * It emits one `rel="preload" as="font"` per woff2 reachable from the entry
 * (vite-react-ssg dist/shared/…:218) with no notion of unicode-range. That is ten
 * subsets, 269.5 KB, against the 73.8 KB of the two latin ones — forced onto all 162
 * prerendered pages, and it defeats the mechanism the subsets exist for. Runs from
 * onPageRendered, which vite-react-ssg calls AFTER renderPreloadLinks.
 */
export function dropOnDemandFontPreloads(html: string): string {
  return html.replace(/<link\b[^>]*\brel="preload"[^>]*>/g, tag => {
    if (!tag.includes('as="font"')) return tag;
    return CRITICAL_FONT_SUBSET.test(tag) ? tag : '';
  });
}

type ManifestChunk = {
  file: string;
  isDynamicEntry?: boolean;
  imports?: string[];
};

/**
 * Strip the modulepreloads vite-react-ssg writes for code a lazy route only loads on demand.
 *
 * Its `collectModules` walks a route chunk's `dynamicImports` as well as its `imports`, so the
 * prerendered /results and /sample began preloading the export dialog, the paywall and the
 * licence dialog, which the page fetches only when a reader opens them. The cost was measurable:
 * direct /results LCP +136 ms in GH#292's cold-load runs, and back within noise once these went.
 *
 * Kept: the static `imports` closure of the entry and of every route module (`src/pages/*`) the
 * page already preloads. Dropped: any other chunk the manifest knows. Hrefs it does not know
 * pass through, because they were judged by nothing here.
 */
export function dropDynamicOnlyPreloads(
  html: string,
  manifest: Record<string, ManifestChunk>
): string {
  const keyByFile = new Map(Object.entries(manifest).map(([key, chunk]) => [chunk.file, key]));
  const preloaded = [...html.matchAll(/<link rel="modulepreload"[^>]*href="\/([^"]+)"[^>]*>/g)]
    .map(m => keyByFile.get(m[1]))
    .filter((key): key is string => key !== undefined);
  const routes = preloaded.filter(key => key.startsWith('src/pages/'));
  if (routes.length === 0) return html;

  const keep = new Set<string>();
  const walk = (key: string) => {
    if (keep.has(key) || !manifest[key]) return;
    keep.add(key);
    manifest[key].imports?.forEach(walk);
  };
  ['index.html', ...routes].forEach(walk);

  return html.replace(/<link rel="modulepreload"[^>]*href="\/([^"]+)"[^>]*>/g, (tag, file) => {
    const key = keyByFile.get(file);
    return key === undefined || keep.has(key) ? tag : '';
  });
}

/**
 * modulepreload hrefs for the locale chunks a page will fetch, English first.
 *
 * initI18n awaits English unconditionally before the URL language, so a non-English page
 * must preload both sets or the tags prioritise the second wave and leave the gating one
 * cold.
 *
 * Throws on a missing entry instead of emitting a dead href: a 404 modulepreload is
 * silent in the network panel and buys nothing, which is exactly the class of bug that
 * survives review.
 */
function localeChunkHref(lang: string, manifest: Record<string, { file: string }>): string {
  // Addressed by emitted chunk, not by source path. `manualChunks` groups a language's eight
  // namespace JSONs into one chunk, and Vite then stops writing the per-source manifest keys
  // this used to read: measured 2026-09-15, the per-source keys went 80 -> 0 while the
  // manifest gained ten `_locale-<lang>-<hash>.js` entries. The hash itself contains dashes
  // (`D9I-ocW2`), so the language cannot be recovered by splitting on one.
  const pattern = new RegExp(`^assets/locale-${lang}-[^/]+\\.js$`);
  const files = [
    ...new Set(
      Object.values(manifest)
        .map(e => e.file)
        .filter(f => pattern.test(f))
    ),
  ];

  // Exactly one, never "the first one". Zero means `manualChunks` stopped producing the chunk
  // and the page would otherwise ship a dead modulepreload, which is silent in the network
  // panel. More than one means the pattern became ambiguous — a regional code such as `en-gb`
  // would make `locale-en-*` match two chunks — and picking either would preload the wrong
  // language for some readers. Both deserve a failed build rather than a quiet guess.
  if (files.length !== 1) {
    throw new Error(
      `vite manifest has ${files.length} chunks matching assets/locale-${lang}-*.js, expected 1`
    );
  }

  return `/${files[0]}`;
}

export function localeChunkHrefs(
  lang: string,
  manifest: Record<string, { file: string }>
): string[] {
  const langs = lang === 'en' ? ['en'] : ['en', lang];
  return langs.map(l => localeChunkHref(l, manifest));
}

let manifestCache: Record<string, ManifestChunk> | null = null;

// Caches on the first call and ignores rootDir on every later one. Safe today: this hook runs
// once per `vite build` process, and every call within that process shares the same rootDir.
// Would need a rootDir-keyed cache if this module were ever reused across builds in one process.
function readViteManifest(rootDir: string): Record<string, ManifestChunk> {
  if (manifestCache) return manifestCache;
  const manifestPath = path.join(rootDir, 'dist', '.vite', 'manifest.json');
  manifestCache = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Record<
    string,
    ManifestChunk
  >;
  return manifestCache;
}

/**
 * The X-Robots-Tag path set, read from `public/_headers` once per build. Cached on the same terms as
 * the manifest above, and with the same caveat about rootDir.
 */
let noindexCache: NoindexRoutes | null = null;

function readNoindexRoutes(rootDir: string): NoindexRoutes {
  if (noindexCache) return noindexCache;
  noindexCache = shippedNoindexRoutes(rootDir);
  return noindexCache;
}

/**
 * Make the page's `robots` meta agree with the `X-Robots-Tag` header `public/_headers` serves for
 * the same path.
 *
 * `index.html` hardcodes `index, follow` and every prerendered page inherited it, including the
 * twenty that the header tells crawlers to drop (GH#257). Google resolves such a conflict toward
 * the restrictive directive; Bing and the AI crawlers publish no resolution rule, so the only
 * state that survives them is both surfaces saying the same thing.
 *
 * The path set is not restated here — `scripts/noindex-routes.ts` derives it from `_headers`,
 * and this is its second consumer. `generate-sitemap.ts` was the first; until now every consumer
 * was a test, which is why the discipline existed and the shipped page was never joined to it.
 *
 * @param basePath the route with its locale prefix already removed, as the caller computes it.
 */
export function applyRobotsMeta(html: string, basePath: string, noindex: NoindexRoutes): string {
  const anchor = /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/;
  if (!anchor.test(html)) {
    throw new Error(
      'ssg-meta-injector: no <meta name="robots" content="..."> to rewrite. Every other ' +
        'rewrite in this module is a bare String.replace, which returns the input unchanged ' +
        'when its anchor is missing — for this one that is GH#257 returning silently, with a ' +
        'noindex page advertising "index, follow" and every gate green. Restore the tag in ' +
        'index.html, or move this rewrite to wherever the tag now comes from.'
    );
  }
  // `max-image-preview:large` is what Google's Discover and large web previews are gated on, and
  // Bing treats it as a directive. A noindex page has no preview to size, so it keeps its value.
  const content = noindex.matches(basePath)
    ? 'noindex, follow'
    : 'index, follow, max-image-preview:large';
  return html.replace(anchor, `<meta name="robots" content="${content}" />`);
}

/**
 * Font subsets needed for each language. Unused — kept because it is the input a
 * per-locale preload would need, and the table itself is still correct.
 *
 * The note that stood here was half right and drew the wrong conclusion from it. It had
 * the mismatch backwards — the hashed /assets/ URL was the PRELOAD, and /files/ was what
 * the stylesheet asked for — and it closed with "fonts still load correctly via CSS
 * @font-face rules", which was false twice over: the families never matched, and
 * /assets/files/ never existed. Both are fixed as of 2026-08-20; see
 * src/__tests__/build/font-loading.test.ts.
 *
 * Preloading per locale is the open question, and it is a measurement, not a decision:
 * Inter's latin-ext alone is 83 KB, so preloading it for de/es/fr/pt/tr may well cost
 * more than the swap it avoids. Only the two latin subsets ride the critical path until
 * someone puts a number on it.
 */
const _LANGUAGE_FONT_SUBSETS: Record<SupportedLanguage, string[]> = {
  en: ['latin'],
  es: ['latin', 'latin-ext'], // Spanish accents: á, é, í, ñ, ü
  pt: ['latin', 'latin-ext'], // Portuguese: ã, ç, õ
  fr: ['latin', 'latin-ext'], // French: é, è, ê, ë, ç
  de: ['latin', 'latin-ext'], // German: ä, ö, ü, ß
  ru: ['latin', 'cyrillic', 'cyrillic-ext'], // Russian: cyrillic for Inter, cyrillic-ext for Plus Jakarta Sans
  ar: ['latin'], // Arabic script not supported, only Latin UI
  ja: ['latin'], // Japanese not supported, only Latin UI
  id: ['latin'], // Indonesian: standard Latin
  tr: ['latin', 'latin-ext'], // Turkish: ş, ğ, ı, ö, ü, ç
};

// Suppress unused variable warning - kept for documentation
void _LANGUAGE_FONT_SUBSETS;

/** A page a search result can land on: neither noindex nor the not-found page. */
function isLandingPage(noindex: NoindexRoutes, basePath: string, route: string): boolean {
  return !noindex.matches(basePath) && !/(^|\/)404$/.test(route);
}

/**
 * The alt text for the social card, and the page's WebPage node naming its search image.
 *
 * The node is emitted here and not from a React component: the entry chunk has no bytes to spare,
 * and a script outside #root cannot cause a hydration mismatch. Its @id is the canonical plus
 * #webpage, which is also the id IntentPage.tsx gives its own WebPage node, so the two join
 * instead of competing.
 */
function previewImageTags(page: {
  canonicalUrl: string;
  title: string | undefined;
  lang: string;
  withWebPage: boolean;
  article: ArticleMeta | undefined;
}): string {
  const alts = `
    <meta property="og:image:alt" content="${escapeHtml(SOCIAL_CARD_ALT)}"/>
    <meta name="twitter:image:alt" content="${escapeHtml(SOCIAL_CARD_ALT)}"/>`;
  if (!page.withWebPage) return alts;
  // A landing page without a title is a defect to fail on, not to paper over: the node's name
  // is the page's title, and a generic stand-in would publish a keyword phrase as our entity.
  if (!page.title) {
    throw new Error(
      `ssg-meta-injector: ${page.canonicalUrl} (lang ${page.lang}) has no meta title, so its ` +
        `WebPage node would have no name. Add one to src/locales/${page.lang}/meta.json.`
    );
  }
  const { article } = page;
  const webPage = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    // The docs have published their WebPage under the bare canonical since 2026-09-04.
    '@id': article ? page.canonicalUrl : `${page.canonicalUrl}#webpage`,
    url: page.canonicalUrl,
    name: page.title,
    ...(article && { description: article.description, dateModified: article.last_updated }),
    inLanguage: page.lang,
    isPartOf: { '@id': WEBSITE_ID },
    primaryImageOfPage: {
      '@type': 'ImageObject',
      url: `${BASE_URL}${SEARCH_IMAGE_PATH}`,
      width: SEARCH_IMAGE_WIDTH,
      height: SEARCH_IMAGE_HEIGHT,
    },
  };
  return [webPage, ...(article ? articleNodes(article) : [])].reduce(
    (tags, node) =>
      `${tags}\n    <script type="application/ld+json">${jsonLdForHead(node)}</script>`,
    alts
  );
}

interface ArticleMeta {
  path: string;
  title: string;
  description: string;
  last_updated: string;
  faq: Record<string, unknown> | undefined;
}

/** Front matter of the markdown article at this address, or undefined for any other page. */
function readArticle(route: string, rootDir: string): ArticleMeta | undefined {
  const entry = MARKDOWN_ARTICLES.find(({ path: articlePath }) => articlePath === route);
  if (!entry) return undefined;
  const docsDir = path.join(rootDir, 'docs');
  const { attributes } = renderMarkdown(
    fs.readFileSync(path.join(docsDir, entry.source), 'utf-8'),
    entry.source
  );
  const field = (name: string): string => {
    const value = attributes[name];
    if (typeof value !== 'string' || !value) {
      throw new Error(`ssg-meta-injector: docs/${entry.source} has no ${name}`);
    }
    return value;
  };
  return {
    path: entry.path,
    title: field('title'),
    description: field('description'),
    last_updated: field('last_updated'),
    faq: attributes.faq_schema
      ? readFaqSchema(path.join(docsDir, '_includes', `${attributes.faq_schema}.html`))
      : undefined,
  };
}

/** The FAQPage node, still stored as the <script> Jekyll includes. */
function readFaqSchema(file: string): Record<string, unknown> {
  const script = /<script[^>]*>([\s\S]*?)<\/script>/.exec(fs.readFileSync(file, 'utf-8'));
  if (!script) throw new Error(`ssg-meta-injector: no JSON-LD in ${file}`);
  return JSON.parse(script[1]) as Record<string, unknown>;
}

/** The JSON-LD only an article has. Not a component: the FAQ text would ship in its chunk too. */
function articleNodes({ path: articlePath, title, faq }: ArticleMeta): Record<string, unknown>[] {
  const trail = articleTrail(articlePath);
  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    // The last item is the page itself, which Google wants without an `item` URL.
    itemListElement: [
      ...trail.map(section => ({ name: section.name, item: `${BASE_URL}${section.path}` })),
      { name: title },
    ].map((item, i) => ({ '@type': 'ListItem', position: i + 1, ...item })),
  };
  return [...(trail.length > 0 ? [breadcrumbs] : []), ...(faq ? [faq] : [])];
}

/** JSON for an inline <script>: `<` is escaped so a string can never close the tag. */
function jsonLdForHead(node: Record<string, unknown>): string {
  return JSON.stringify(node).replace(/</g, '\\u003c');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Special meta tags for 404 page (not in meta.json)
 */
const NOT_FOUND_META: Record<string, string> = {
  title: 'Page Not Found | SafeUnfollow.app',
  description: "The page you're looking for doesn't exist. It might have been moved or deleted.",
  ogTitle: 'Page Not Found',
  twitterDescription: "The page you're looking for doesn't exist.",
};

function loadMetaJson(lang: string, rootDir: string, route: string): Record<string, string> {
  // Special handling for 404 page
  if (route === '/404' || route.endsWith('/404')) {
    return NOT_FOUND_META;
  }

  let meta: Record<string, unknown>;
  try {
    const metaPath = path.join(rootDir, 'src', 'locales', lang, 'meta.json');
    const content = fs.readFileSync(metaPath, 'utf-8');
    meta = JSON.parse(content);
  } catch {
    // Fallback to English
    const enPath = path.join(rootDir, 'src', 'locales', 'en', 'meta.json');
    const content = fs.readFileSync(enPath, 'utf-8');
    meta = JSON.parse(content);
  }

  // Extract base path (strip language prefix) for route-specific meta lookup
  const langPrefixPattern = createLanguagePrefixRegex();
  const basePath = route.replace(langPrefixPattern, '/') || '/';

  // Merge route-specific overrides if available
  const routes = meta.routes as Record<string, Record<string, string>> | undefined;
  if (routes && routes[basePath]) {
    const { routes: _unused, ...defaults } = meta;
    return { ...defaults, ...routes[basePath] } as Record<string, string>;
  }

  // Return base meta (without routes key)
  const { routes: _unused, ...defaults } = meta;
  return defaults as Record<string, string>;
}

/**
 * SSG hook to inject localized meta tags, canonical, hreflang for each page
 */
export async function injectLocalizedMeta(
  route: string,
  renderedHTML: string,
  rootDir: string
): Promise<string> {
  // Normalize route to always start with /
  // vite-react-ssg may pass routes without leading slash (e.g., "results" instead of "/results")
  const normalizedRoute = route.startsWith('/') ? route : `/${route}`;

  // Normalize route for canonical URL.
  //
  // Eight `/wizard/step/N` pages per language used to be canonicalized back to
  // `/wizard` here, because they were one page behind eight addresses. The
  // guide is a dialog on /upload now (GH#102) and those routes no longer
  // exist, so there is nothing to collapse: every prerendered route is its own
  // canonical. `?guide=1` and `?step=N` never reach this hook — vite-react-ssg
  // renders paths, not query strings.
  const canonicalPath = normalizedRoute === '/' ? '' : normalizedRoute.replace(/\/$/, '');
  const canonicalUrl = `${BASE_URL}${canonicalPath || '/'}`;

  // Get base path without language prefix for hreflang
  const langPrefixPattern = createLanguagePrefixRegex();
  const basePath = normalizedRoute.replace(langPrefixPattern, '/') || '/';
  const normalizedBasePath = basePath === '/' ? '' : basePath;

  // Extract language from route
  const langMatch = normalizedRoute.match(langPrefixPattern);
  const currentLang = langMatch ? langMatch[1] : 'en';

  // Load localized meta tags (with special handling for 404)
  const article = readArticle(normalizedRoute, rootDir);
  const metaTags: Record<string, string> = article
    ? { title: article.title, description: article.description }
    : loadMetaJson(currentLang, rootDir, normalizedRoute);
  const escapedTitle = escapeHtml(metaTags.title || 'Instagram Unfollowers');
  const escapedDescription = escapeHtml(metaTags.description || '');
  const escapedOgTitle = escapeHtml(metaTags.ogTitle || metaTags.title || '');
  const escapedTwitterDesc = escapeHtml(metaTags.twitterDescription || metaTags.description || '');
  const localeCode = getLocaleCode(currentLang);

  // Pages that exist in English only advertise no alternates. Emitting the full
  // SUPPORTED_LANGUAGES list here would name nine URLs no build emits — the same defect
  // scripts/generate-sitemap.ts records at its EXCLUDE_PATTERNS comment, from the other end.
  const englishOnly = isEnglishOnlyPath(basePath);

  // Generate hreflang links
  const hreflangLinks = englishOnly
    ? ''
    : SUPPORTED_LANGUAGES.map(lang => {
        const url =
          lang === 'en'
            ? `${BASE_URL}${normalizedBasePath || '/'}`
            : `${BASE_URL}/${lang}${normalizedBasePath}`;
        return `<link rel="alternate" hreflang="${lang}" href="${url}"/>`;
      }).join('\n    ');

  // x-default names a URL too, so it goes with them.
  const xDefaultUrl = `${BASE_URL}${normalizedBasePath || '/'}`;
  const xDefaultLink = englishOnly
    ? ''
    : `<link rel="alternate" hreflang="x-default" href="${xDefaultUrl}"/>`;

  // Canonical link
  const canonicalLink = `<link rel="canonical" href="${canonicalUrl}"/>`;

  // Same guard, same reason, weaker medium: these name a locale code rather than a URL, so
  // nothing here can crawl to a 404 — but an English-only page still claims nine locales it
  // does not have.
  const alternateLocales = englishOnly
    ? ''
    : Object.values(LOCALE_CODES)
        .filter(locale => locale !== localeCode)
        .map(locale => `<meta property="og:locale:alternate" content="${locale}"/>`)
        .join('\n    ');

  // Preload the locale chunks this page will fetch during hydration, so they start
  // downloading with the entry bundle instead of after it parses.
  const preloadTags = localeChunkHrefs(currentLang, readViteManifest(rootDir))
    .map(href => `<link rel="modulepreload" crossorigin href="${href}">`)
    .join('\n    ');

  const noindexRoutes = readNoindexRoutes(rootDir);
  const imageTags = previewImageTags({
    canonicalUrl,
    title: metaTags.title,
    lang: currentLang,
    // A noindex page has no thumbnail to steer; the 404 page is nobody's landing page.
    withWebPage: isLandingPage(noindexRoutes, basePath, normalizedRoute),
    article,
  });

  // SEO tags to inject before </head>
  const seoTags = `
    <!-- SSG SEO: canonical, hreflang, og:locale -->
    ${canonicalLink}
    ${hreflangLinks}
    ${xDefaultLink}
    <meta property="og:locale" content="${localeCode}"/>
    ${alternateLocales}
    <!-- SSG i18n: preload locale chunks for the entry bundle -->
    ${preloadTags}
    ${imageTags}
  `;

  // OG image URL - static image for all languages (no per-locale image endpoint). The file name
  // is versioned because every cache that shows it is keyed by URL: see config/preview-images.ts.
  const ogImageUrl = `${BASE_URL}${SOCIAL_CARD_PATH}`;

  // Replace all meta tags in HTML
  let html = renderedHTML;

  // 0. Replace <html lang="en"> with current language (+ dir="rtl" for Arabic)
  const isRtl = RTL_LANGUAGES.includes(currentLang as (typeof RTL_LANGUAGES)[number]);
  const htmlOpenTag = isRtl
    ? `<html lang="${currentLang}" dir="rtl"`
    : `<html lang="${currentLang}"`;
  html = html.replace(/<html\s+lang="[^"]*"(\s+dir="[^"]*")?/, htmlOpenTag);

  // 1. Replace <title>
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${escapedTitle}</title>`);

  // 2. Replace <meta name="description">
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"/,
    `<meta name="description" content="${escapedDescription}"`
  );

  // 2a. Make <meta name="robots"> agree with the X-Robots-Tag header for this path (GH#257).
  // Unlike its neighbours this one throws when its anchor is absent — see applyRobotsMeta.
  html = applyRobotsMeta(html, basePath, noindexRoutes);

  // 4. Replace <meta property="og:title">
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"/,
    `<meta property="og:title" content="${escapedOgTitle}"`
  );

  // 5. Replace <meta property="og:description">
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"/,
    `<meta property="og:description" content="${escapedDescription}"`
  );

  // 6. Replace <meta property="og:image">
  html = html.replace(
    /<meta\s+property="og:image"\s+content="[^"]*"/,
    `<meta property="og:image" content="${ogImageUrl}"`
  );
  html = html.replace(
    /<meta\s+property="og:image:width"\s+content="[^"]*"/,
    `<meta property="og:image:width" content="${SOCIAL_CARD_WIDTH}"`
  );
  html = html.replace(
    /<meta\s+property="og:image:height"\s+content="[^"]*"/,
    `<meta property="og:image:height" content="${SOCIAL_CARD_HEIGHT}"`
  );
  // The alt tags are written once, in seoTags; drop any the shell carries so a page never has two.
  html = html.replace(/<meta\s+(?:property="og:image:alt"|name="twitter:image:alt")[^>]*>\s*/g, '');

  // 7. Replace <meta property="og:url">
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"/,
    `<meta property="og:url" content="${canonicalUrl}"`
  );

  // 8. Replace <meta name="twitter:title">
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"/,
    `<meta name="twitter:title" content="${escapedOgTitle}"`
  );

  // 9. Replace <meta name="twitter:description">
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"/,
    `<meta name="twitter:description" content="${escapedTwitterDesc}"`
  );

  // 10. Replace <meta name="twitter:image">
  html = html.replace(
    /<meta\s+name="twitter:image"\s+content="[^"]*"/,
    `<meta name="twitter:image" content="${ogImageUrl}"`
  );

  // Remove old og:locale and og:locale:alternate (will be added in seoTags)
  html = html.replace(/<meta\s+property="og:locale"\s+content="[^"]*"\s*\/?>\s*/g, '');
  html = html.replace(/<meta\s+property="og:locale:alternate"\s+content="[^"]*"\s*\/?>\s*/g, '');

  // Drop the whole-asset-graph font preloads vite-react-ssg appended before this hook ran
  html = dropOnDemandFontPreloads(html);
  // ...and the on-demand chunks it preloads for a lazy route (GH#292). Runs before the locale
  // preloads go in, so those are never judged here.
  html = dropDynamicOnlyPreloads(html, readViteManifest(rootDir));

  // Inject SEO tags before </head>, then drop the developer comments from the head
  return stripHeadComments(html.replace('</head>', `${seoTags}</head>`));
}

/**
 * Drop developer comments from the prerendered `<head>`.
 *
 * `index.html` documents its own decisions (GH#99, GH#36, the CSP and font notes) and every
 * prerendered page used to ship those ~5 KB verbatim — ~2.2 KB gzip per page, in the first
 * round-trip. The source keeps them; only the output loses them.
 *
 * Scoped to `<head>` on purpose: React 18 SSR writes `<!-- -->` text-node separators inside
 * `#root`, and stripping those makes hydration mismatch. Inline `<script>` bodies are passed
 * through untouched so a `<!--` inside a JS string is never mistaken for a comment. IE
 * conditional comments (`<!--[if`) are kept.
 */
export function stripHeadComments(html: string): string {
  const headEnd = html.indexOf('</head>');
  if (headEnd === -1) return html;
  const head = html
    .slice(0, headEnd)
    .replace(
      /(<script\b[\s\S]*?<\/script>)|<!--(?!\[if)[\s\S]*?-->\s*/g,
      (_match, script: string | undefined) => script ?? ''
    );
  return head + html.slice(headEnd);
}
