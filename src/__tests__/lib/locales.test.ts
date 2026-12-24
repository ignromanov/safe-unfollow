import * as fs from 'fs';
import * as path from 'path';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@/config/languages';
import { INTENT_PATHS } from '@/config/intent-pages';
import { LEGAL_PATHS } from '@/config/legal-pages';
import { foldPlurals, pluralBase } from '@tests/utils/plural-keys';

const LOCALES_DIR = path.resolve(__dirname, '../../locales');

const REQUIRED_NAMESPACES = [
  'common',
  'hero',
  'wizard',
  'upload',
  'results',
  'faq',
  'howto',
  'meta',
] as const;

type Namespace = (typeof REQUIRED_NAMESPACES)[number];

/**
 * Recursively extracts all keys from a nested object
 * Returns keys in dot notation (e.g., "buttons.back", "features.local.title")
 */
function extractKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];

  for (const key of Object.keys(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    const value = obj[key];

    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      keys.push(...extractKeys(value as Record<string, unknown>, fullKey));
    } else {
      keys.push(fullKey);
    }
  }

  return keys;
}

/**
 * Recursively checks for empty strings in a nested object
 * Returns array of keys with empty values
 */
function findEmptyStrings(obj: Record<string, unknown>, prefix = ''): string[] {
  const emptyKeys: string[] = [];

  for (const key of Object.keys(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    const value = obj[key];

    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      emptyKeys.push(...findEmptyStrings(value as Record<string, unknown>, fullKey));
    } else if (typeof value === 'string' && value.trim() === '') {
      emptyKeys.push(fullKey);
    }
  }

  return emptyKeys;
}

/**
 * Loads and parses a JSON file
 */
function loadJsonFile(filePath: string): Record<string, unknown> | null {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(content) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * A meta.json key is excluded from the cross-locale parity check only when its page exists in
 * English alone: the intent pages (`INTENT_PATHS`) and, since v1.7.0, the legal pages
 * (`LEGAL_PATHS` — every locale copy is a 308 to the English page). Never by matching on
 * `routes.` generally, which would also swallow `/upload` and `/results` and silently disable
 * parity for them. Both lists are the ones the routes read, so a new English-only page does not
 * reopen this hole. Named rather than inlined, so the control below tests the real predicate.
 */
const ENGLISH_ONLY_PATHS = [...INTENT_PATHS, ...LEGAL_PATHS];
function isEnglishOnlyMetaKey(key: string): boolean {
  return ENGLISH_ONLY_PATHS.some(p => key.startsWith(`routes.${p}.`));
}

describe('i18n Localization System', () => {
  describe('namespace file existence', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      describe(`${lang} language`, () => {
        for (const namespace of REQUIRED_NAMESPACES) {
          it(`should have ${namespace}.json file`, () => {
            const filePath = path.join(LOCALES_DIR, lang, `${namespace}.json`);
            const exists = fs.existsSync(filePath);

            expect(exists).toBe(true);
          });
        }
      });
    }
  });

  describe('valid JSON structure', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      describe(`${lang} language`, () => {
        for (const namespace of REQUIRED_NAMESPACES) {
          it(`should have valid JSON in ${namespace}.json`, () => {
            const filePath = path.join(LOCALES_DIR, lang, `${namespace}.json`);
            const content = fs.readFileSync(filePath, 'utf-8');

            expect(() => JSON.parse(content)).not.toThrow();

            const parsed = JSON.parse(content);
            expect(typeof parsed).toBe('object');
            expect(parsed).not.toBeNull();
          });
        }
      });
    }
  });

  describe('key consistency across languages', () => {
    // Use English as the reference language
    const referenceLanguage: SupportedLanguage = 'en';

    for (const namespace of REQUIRED_NAMESPACES) {
      describe(`${namespace} namespace`, () => {
        const referenceFilePath = path.join(LOCALES_DIR, referenceLanguage, `${namespace}.json`);
        const referenceData = loadJsonFile(referenceFilePath);

        if (!referenceData) {
          it.skip('reference file not found', () => {});
          return;
        }

        // The three intent-page route entries under `meta.routes` are English-only by design
        // (src/config/intent-pages.ts) — the pages they describe are registered on the root
        // route object alone and never render in any other locale. Derived from INTENT_PATHS
        // rather than named here by hand, so a fourth intent page does not reopen this hole.
        const referenceKeys = foldPlurals(extractKeys(referenceData))
          .filter(key => namespace !== 'meta' || !isEnglishOnlyMetaKey(key))
          .sort();

        for (const lang of SUPPORTED_LANGUAGES) {
          if (lang === referenceLanguage) continue;

          it(`should have all keys from English in ${lang}`, () => {
            const filePath = path.join(LOCALES_DIR, lang, `${namespace}.json`);
            const data = loadJsonFile(filePath);

            expect(data).not.toBeNull();

            const langKeys = foldPlurals(extractKeys(data!)).sort();
            const missingKeys = referenceKeys.filter(key => !langKeys.includes(key));

            if (missingKeys.length > 0) {
              throw new Error(
                `Missing keys in ${lang}/${namespace}.json:\n  - ${missingKeys.join('\n  - ')}`
              );
            }

            expect(missingKeys).toEqual([]);
          });

          it(`should not have extra keys in ${lang} that are not in English`, () => {
            const filePath = path.join(LOCALES_DIR, lang, `${namespace}.json`);
            const data = loadJsonFile(filePath);

            expect(data).not.toBeNull();

            const langKeys = foldPlurals(extractKeys(data!)).sort();
            const extraKeys = langKeys.filter(key => !referenceKeys.includes(key));

            if (extraKeys.length > 0) {
              throw new Error(
                `Extra keys in ${lang}/${namespace}.json (not in English):\n  - ${extraKeys.join('\n  - ')}`
              );
            }

            expect(extraKeys).toEqual([]);
          });
        }
      });
    }
  });

  describe('the meta English-only carve-out is narrow', () => {
    // The control the carve-out above needs: proof that widening the predicate to
    // `key.startsWith('routes.')` — which would silently disable parity for /upload and
    // /results in every non-English locale — would turn this test red.
    it('excludes only the English-only page keys, not routes.* generally', () => {
      expect(isEnglishOnlyMetaKey('routes./upload.title')).toBe(false);
      expect(isEnglishOnlyMetaKey('routes./results.title')).toBe(false);
      expect(isEnglishOnlyMetaKey('routes./privacy.title')).toBe(true);
      expect(isEnglishOnlyMetaKey('routes./terms.title')).toBe(true);
      expect(isEnglishOnlyMetaKey(`routes.${INTENT_PATHS[0]}.title`)).toBe(true);
    });
  });

  describe('plural forms', () => {
    const pluralBasesOf = (keys: ReadonlySet<string>) =>
      [...keys].map(key => pluralBase(key, keys)).filter((base): base is string => base !== null);

    for (const lang of SUPPORTED_LANGUAGES) {
      it(`should give every plural string exactly the forms ${lang} has`, () => {
        const categories = new Intl.PluralRules(lang).resolvedOptions().pluralCategories;
        const problems: string[] = [];

        for (const namespace of REQUIRED_NAMESPACES) {
          const data = loadJsonFile(path.join(LOCALES_DIR, lang, `${namespace}.json`));
          const english = loadJsonFile(path.join(LOCALES_DIR, 'en', `${namespace}.json`));
          expect(data).not.toBeNull();
          expect(english).not.toBeNull();

          const keys = new Set(extractKeys(data!));
          // English decides which strings are plural: a locale that dropped every form of one
          // has nothing left of its own to be checked against.
          const englishBases = new Set(pluralBasesOf(new Set(extractKeys(english!))));

          for (const base of new Set([...englishBases, ...pluralBasesOf(keys)])) {
            if (!englishBases.has(base)) {
              problems.push(`${namespace}: ${base} is not a plural string in en`);
            }
            if (keys.has(base)) problems.push(`${namespace}: flat key ${base}`);

            for (const form of ['zero', 'one', 'two', 'few', 'many', 'other'] as const) {
              const has = keys.has(`${base}_${form}`);
              if (has === categories.includes(form)) continue;
              problems.push(`${namespace}: ${has ? 'unexpected' : 'missing'} ${base}_${form}`);
            }
          }
        }

        expect(problems).toEqual([]);
      });
    }

    it('treats a suffix without an _other sibling as an ordinary key', () => {
      expect(foldPlurals(['step_one', 'item_one', 'item_other'])).toEqual(['step_one', 'item']);
    });
  });

  describe('no empty strings', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      describe(`${lang} language`, () => {
        for (const namespace of REQUIRED_NAMESPACES) {
          it(`should not have empty strings in ${namespace}.json`, () => {
            const filePath = path.join(LOCALES_DIR, lang, `${namespace}.json`);
            const data = loadJsonFile(filePath);

            expect(data).not.toBeNull();

            const emptyKeys = findEmptyStrings(data!);

            if (emptyKeys.length > 0) {
              throw new Error(
                `Empty strings found in ${lang}/${namespace}.json:\n  - ${emptyKeys.join('\n  - ')}`
              );
            }

            expect(emptyKeys).toEqual([]);
          });
        }
      });
    }
  });

  describe('translation completeness summary', () => {
    it('should report translation coverage for all languages', () => {
      const referenceLanguage: SupportedLanguage = 'en';
      const coverage: Record<string, { total: number; translated: number }> = {};

      for (const lang of SUPPORTED_LANGUAGES) {
        if (lang === referenceLanguage) continue;

        let totalKeys = 0;
        let translatedKeys = 0;

        for (const namespace of REQUIRED_NAMESPACES) {
          const refPath = path.join(LOCALES_DIR, referenceLanguage, `${namespace}.json`);
          const langPath = path.join(LOCALES_DIR, lang, `${namespace}.json`);

          const refData = loadJsonFile(refPath);
          const langData = loadJsonFile(langPath);

          if (refData && langData) {
            // Same carve-out as the parity check above: the three intent-page route keys are
            // English-only by design, so counting them as untranslated would keep a
            // fully-translated locale from ever reporting 100%.
            const refKeys = foldPlurals(extractKeys(refData)).filter(
              key => namespace !== 'meta' || !isEnglishOnlyMetaKey(key)
            );
            const langKeys = foldPlurals(extractKeys(langData));

            totalKeys += refKeys.length;
            translatedKeys += refKeys.filter(key => langKeys.includes(key)).length;
          }
        }

        coverage[lang] = { total: totalKeys, translated: translatedKeys };
      }

      // Coverage summary (informational only)
      // eslint-disable-next-line no-console
      console.log('\nTranslation Coverage Summary:');
      // eslint-disable-next-line no-console
      console.log('─'.repeat(40));

      for (const [lang, stats] of Object.entries(coverage)) {
        const percentage =
          stats.total > 0 ? ((stats.translated / stats.total) * 100).toFixed(1) : '0.0';
        // eslint-disable-next-line no-console
        console.log(`  ${lang}: ${stats.translated}/${stats.total} keys (${percentage}%)`);
      }

      // eslint-disable-next-line no-console
      console.log('─'.repeat(40));

      // This test always passes - it's for informational purposes
      expect(true).toBe(true);
    });
  });

  describe('value type consistency', () => {
    const referenceLanguage: SupportedLanguage = 'en';

    for (const namespace of REQUIRED_NAMESPACES) {
      describe(`${namespace} namespace`, () => {
        const referenceFilePath = path.join(LOCALES_DIR, referenceLanguage, `${namespace}.json`);
        const referenceData = loadJsonFile(referenceFilePath);

        if (!referenceData) {
          it.skip('reference file not found', () => {});
          return;
        }

        for (const lang of SUPPORTED_LANGUAGES) {
          if (lang === referenceLanguage) continue;

          it(`should have same value types as English in ${lang}`, () => {
            const filePath = path.join(LOCALES_DIR, lang, `${namespace}.json`);
            const data = loadJsonFile(filePath);

            expect(data).not.toBeNull();

            const referenceKeys = new Set(extractKeys(referenceData));
            const langKeys = new Set(extractKeys(data!));
            const typeMismatches: string[] = [];

            for (const key of new Set([...referenceKeys, ...langKeys])) {
              const base = pluralBase(key, langKeys) ?? pluralBase(key, referenceKeys);
              const refValue = getNestedValue(referenceData, base ? `${base}_other` : key);
              if (refValue === undefined) continue;
              const langValue = getNestedValue(data!, key);

              if (langValue !== undefined) {
                const refType = typeof refValue;
                const langType = typeof langValue;

                if (refType !== langType) {
                  typeMismatches.push(`${key}: expected ${refType}, got ${langType}`);
                }
              }
            }

            if (typeMismatches.length > 0) {
              throw new Error(
                `Type mismatches in ${lang}/${namespace}.json:\n  - ${typeMismatches.join('\n  - ')}`
              );
            }

            expect(typeMismatches).toEqual([]);
          });
        }
      });
    }
  });
});

/**
 * Gets a nested value from an object using dot notation
 */
function getNestedValue(obj: Record<string, unknown>, path: string): unknown {
  const keys = path.split('.');
  let current: unknown = obj;

  for (const key of keys) {
    if (current === null || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[key];
  }

  return current;
}
