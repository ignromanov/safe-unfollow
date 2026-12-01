import type { SupportedLanguage, I18nNamespace } from '@/config/languages';

type LocaleBundleLoader = () => Promise<{ default: Record<I18nNamespace, any> }>;

/**
 * One dynamic import per language rather than a two-variable `./${lang}/${ns}.json` glob.
 *
 * The two-variable template forced Vite to inline an 80-entry lookup table (~11 KB pre-minify)
 * into the entry chunk even though `manualChunks` already collapsed each language into one
 * chunk (`locale-<lang>-<hash>.js`). Ten explicit loaders emit the exact same ten chunks with
 * a fraction of the entry overhead, and each bundle module uses `satisfies Record<I18nNamespace, unknown>`
 * so adding a namespace to `I18N_NAMESPACES` cannot silently drift.
 *
 * Lives in its own module so tests can `vi.mock('@/locales/loadLanguageResources', ...)`.
 */
const LOCALE_LOADERS: Record<SupportedLanguage, LocaleBundleLoader> = {
  en: () => import('./bundle-en'),
  ar: () => import('./bundle-ar'),
  de: () => import('./bundle-de'),
  es: () => import('./bundle-es'),
  fr: () => import('./bundle-fr'),
  id: () => import('./bundle-id'),
  ja: () => import('./bundle-ja'),
  pt: () => import('./bundle-pt'),
  ru: () => import('./bundle-ru'),
  tr: () => import('./bundle-tr'),
};

export async function loadLanguageResources(
  lang: SupportedLanguage
): Promise<Record<I18nNamespace, any>> {
  const mod = await LOCALE_LOADERS[lang]();
  return mod.default;
}
