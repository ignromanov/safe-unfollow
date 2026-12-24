import { describe, expect, it } from 'vitest';
import resultsEN from '@/locales/en/results.json';
import { SUPPORTED_LANGUAGES } from '@/config/languages';
import { BADGE_ORDER } from '@/core/badges';
import { foldPlurals } from '@tests/utils/plural-keys';

/**
 * Neither list is written by hand. i18next falls back to the key string rather
 * than to English, so a key present in `en` and missing in one locale ships a
 * raw dotted path on a live page — and a test that enumerates the keys it
 * checks stops covering the next key somebody adds.
 */
const keyPaths = (obj: unknown, prefix = ''): string[] =>
  Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
    typeof v === 'string' ? [`${prefix}${k}`] : keyPaths(v, `${prefix}${k}.`)
  );

describe('results copy parity', () => {
  // Which plural forms each language needs is checked in `lib/locales.test.ts`.
  const english = foldPlurals(keyPaths(resultsEN)).sort();

  it('should have found the English keys at all', () => {
    expect(english.length).toBeGreaterThan(20); // the instrument fired
  });

  it.each(SUPPORTED_LANGUAGES)('should carry every English key in %s', async code => {
    const bundle = (await import(`../../locales/${code}/results.json`)).default;

    expect(foldPlurals(keyPaths(bundle)).sort()).toEqual(english);
  });

  it.each(SUPPORTED_LANGUAGES)(
    'should provide a non-empty filter hint for every badge in %s',
    async code => {
      const bundle = (await import(`../../locales/${code}/results.json`)).default;
      const hints = bundle.filters?.hints as Record<string, string> | undefined;

      expect(hints).toBeDefined();
      for (const badge of BADGE_ORDER) {
        expect(hints?.[badge]?.trim().length, `${code}: filters.hints.${badge}`).toBeGreaterThan(0);
      }
    }
  );

  /**
   * `unfollowed` is read from `recently_unfollowed_profiles`: accounts the READER left. Until
   * GH#34 five locales named the opposite direction, right where a reader looks for people who
   * left them. Exact retired strings, so this catches a revert and not a new wrong wording.
   */
  const RETIRED_INVERTED_LABELS = [
    'Отписались',
    'Недавно отписались',
    'Dejaron de seguirte',
    'Deixaram de Seguir',
    'Deixou de seguir recentemente',
    'Takibi Bırakanlar',
    'Son takibi bırakanlar',
    'ألغوا المتابعة',
    'ألغوا المتابعة مؤخراً',
  ];

  it.each(SUPPORTED_LANGUAGES)(
    'should not name the accounts the reader left as people who left the reader in %s',
    async code => {
      const results = (await import(`../../locales/${code}/results.json`)).default;
      const common = (await import(`../../locales/${code}/common.json`)).default;

      for (const label of [
        results.stats.unfollowed,
        results.badges.unfollowed,
        common.badges.unfollowed,
      ]) {
        expect(RETIRED_INVERTED_LABELS).not.toContain(label);
      }
    }
  );
});
