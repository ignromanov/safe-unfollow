import { describe, expect, it } from 'vitest';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@/config/languages';
import { ALL_DIAGNOSTIC_ERROR_CODES, createDiagnosticError } from '@/core/types';

type Copy = { title: string; message: string; fix: string; fixLarge?: string };
type Diagnostic = { errors: Record<string, Copy> };

const BUNDLES = import.meta.glob<{ diagnostic: Diagnostic }>('../../locales/*/upload.json', {
  eager: true,
  import: 'default',
});

const errorsFor = (lang: SupportedLanguage) =>
  BUNDLES[`../../locales/${lang}/upload.json`].diagnostic.errors;

/** Our translations of the one category the narrow export keeps. Not checked inside the app. */
const FOLLOWERS_CATEGORY: Record<SupportedLanguage, string> = {
  ar: 'المتابعون والمتابَعون',
  de: 'Follower und Gefolgte',
  en: 'Followers and following',
  es: 'Seguidores y seguidos',
  fr: 'Abonnés et abonnements',
  id: 'Pengikut dan mengikuti',
  ja: 'フォロワーとフォロー中',
  pt: 'Seguidores e seguindo',
  ru: 'Подписчики и подписки',
  tr: 'Takipçiler ve takip edilenler',
};

describe('what the error screen tells the reader to request', () => {
  it.each(SUPPORTED_LANGUAGES)('%s: the narrow export only where the file is too big', lang => {
    const narrow = Object.entries(errorsFor(lang))
      .filter(([, { fix }]) => fix.includes(FOLLOWERS_CATEGORY[lang]))
      .map(([code]) => code);
    expect(narrow.sort()).toEqual(['FILE_TOO_LARGE', 'TOO_MANY_ENTRIES']);
  });

  it.each(SUPPORTED_LANGUAGES)(
    '%s: asks for JSON only of the HTML export we could not read',
    lang => {
      const json = Object.entries(errorsFor(lang))
        .filter(([code, { fix }]) => code !== 'NOT_ZIP' && /JSON/.test(fix))
        .map(([code]) => code);
      expect(json).toEqual(['HTML_FORMAT']);
    }
  );

  it.each(SUPPORTED_LANGUAGES)('%s: says what to do when the archive came in parts', lang => {
    expect(errorsFor(lang).NOT_INSTAGRAM_EXPORT.fixLarge).toBeTruthy();
  });

  // The strings in src/core are the fallback and what a copied report carries.
  it('gives the same advice in src/core as in the English bundle', () => {
    const en = errorsFor('en');
    const translated = ALL_DIAGNOSTIC_ERROR_CODES.filter(code => en[code]);
    const pick = (fixOf: (code: (typeof translated)[number]) => string) =>
      Object.fromEntries(translated.map(code => [code, fixOf(code)]));
    expect(pick(code => createDiagnosticError(code).fix)).toEqual(pick(code => en[code].fix));
  });
});
