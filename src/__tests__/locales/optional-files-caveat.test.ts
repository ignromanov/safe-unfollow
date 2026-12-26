import { createInstance } from 'i18next';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@/config/languages';

const BUNDLES = import.meta.glob<Record<string, unknown>>('../../locales/*/results.json', {
  eager: true,
  import: 'default',
});

const INTERPOLATION_MARKER = 'Close friend & Unfollowed by you';

/**
 * GH#117: `caveat.optionalFiles.body` uses a single `{{lists}}` interpolation
 * populated via `Intl.ListFormat` from existing `badges.*` keys. The generic
 * locale parity test checks key presence only, not placeholders, so a dropped
 * `{{lists}}` in one locale would ship without naming the affected badges.
 */
function hasListsInterpolation(body: string): boolean {
  return body.includes('{{lists}}');
}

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

describe('optional-files caveat copy across all locales (GH#117)', () => {
  describe.each(SUPPORTED_LANGUAGES)('in %s', language => {
    const bundle = BUNDLES[`../../locales/${language}/results.json`] as {
      badges: Record<string, string>;
      caveat: {
        optionalFiles?: { title?: string; body?: string };
      };
    };

    it('provides non-empty title and body with the {{lists}} placeholder', () => {
      const copy = bundle.caveat.optionalFiles;
      expect(copy?.title?.trim().length).toBeGreaterThan(0);
      expect(copy?.body?.trim().length).toBeGreaterThan(0);
      expect(hasListsInterpolation(copy?.body ?? '')).toBe(true);
    });

    it('interpolates {{lists}} through real i18next and reassures on Not following back', async () => {
      const t = await translator(language);
      const rendered = String(
        t('caveat.optionalFiles.body' as never, { lists: INTERPOLATION_MARKER } as never)
      );

      expect(rendered).toContain(INTERPOLATION_MARKER);
      expect(rendered).not.toContain('{{');
      expect(rendered).not.toContain('caveat.optionalFiles');
      expect(rendered).toContain(bundle.badges.notFollowingBack);
    });
  });

  it('control: rejects a translation that dropped the {{lists}} placeholder', () => {
    expect(hasListsInterpolation('Counts may be empty or too low.')).toBe(false);
    expect(hasListsInterpolation('Counts for {{lists}} may be empty or too low.')).toBe(true);
  });
});
