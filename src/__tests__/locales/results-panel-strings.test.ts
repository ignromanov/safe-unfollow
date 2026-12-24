/**
 * The results panel strings through real i18next: every plural form a language needs must
 * resolve, take the number formatted for that language and leave no placeholder behind.
 */
import { createInstance } from 'i18next';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@/config/languages';
import resultsEN from '@/locales/en/results.json';

const BUNDLES = import.meta.glob<Record<string, unknown>>('../../locales/*/results.json', {
  eager: true,
  import: 'default',
});

const KEYS = [
  ...[
    'notFollowingBack',
    'unfollowed',
    'notFollowedBack',
    'mutuals',
    'pending',
    'followers',
    'following',
    'all',
  ].map(list => `lists.headline.${list}`),
  'lists.accounts',
  'export.dialog.scope',
  'empty.showAllMatches',
];
const COUNTS = [1, 2, 5, 1180, 1000000];

async function translator(lang: SupportedLanguage) {
  const i18n = createInstance();
  await i18n.init({
    lng: lang,
    fallbackLng: false,
    ns: ['results'],
    defaultNS: 'results',
    resources: { [lang]: { results: BUNDLES[`../../locales/${lang}/results.json`]! } },
    interpolation: { escapeValue: false },
  });
  return i18n.getFixedT(lang, 'results');
}

describe('results panel strings', () => {
  for (const lang of SUPPORTED_LANGUAGES) {
    it(`${lang}: counts render formatted, with no raw key or placeholder`, async () => {
      const t = await translator(lang);
      const format = new Intl.NumberFormat(lang);

      for (const key of KEYS) {
        for (const count of COUNTS) {
          const text = String(t(key as never, { count, list: resultsEN.badges.mutuals } as never));
          const where = `${key} with ${count}: ${text}`;

          expect(text, where).toContain(format.format(count));
          expect(text, where).not.toContain(key);
          expect(text, where).not.toContain('{{');
        }
      }
    });
  }
});
