import { describe, expect, it } from 'vitest';

import { SUPPORTED_LANGUAGES } from '@/config/languages';

// The locale gate (loadLanguageResources) has no interpolation check, so a dropped
// placeholder ships silently. Checked here for the scope bar in the format dialog
// (ExportScopeBar), which replaced the caption under the Export button.
const BUNDLES = import.meta.glob<Record<string, unknown>>('../../locales/*/results.json', {
  eager: true,
  import: 'default',
});

function bundleFor(language: string): Record<string, any> {
  const entry = Object.entries(BUNDLES).find(([path]) => path.includes(`/${language}/`));
  if (!entry) throw new Error(`no results.json for ${language}`);
  return entry[1] as Record<string, any>;
}

describe('export.scope', () => {
  it('exists in every supported language with its placeholders intact', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      const scope = bundleFor(language).export?.scope;
      expect(scope, `${language} export.scope`).toBeTruthy();
      expect(String(scope.inFile), `${language} inFile`).toContain('{{rows}}');
      expect(String(scope.inFile), `${language} inFile`).toContain('{{total}}');
      expect(String(scope.more), `${language} more`).toContain('{{rest}}');
      expect(String(scope.free), `${language} free`).not.toBe('');
      expect(String(scope.pro), `${language} pro`).toContain('Pro');
    }
  });

  // `count` would switch i18next into plural lookup (`more_one`, `more_other`), and the
  // bar's numbers are preformatted strings: a key that resolves to nothing shows itself.
  it('never names its number `count`', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      for (const value of Object.values(bundleFor(language).export.scope)) {
        expect(String(value), language).not.toContain('{{count}}');
      }
    }
  });

  // The price lives in the Pro sheet only; the bar names Pro and says how much it opens.
  const PRICE = /[$€£]|\d+[.,]\d{2}|\d\s*(?:USD|EUR|GBP|dollars?|euros?)\b|\b(?:USD|EUR|GBP)\s*\d/i;

  it('never states a price', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      for (const value of Object.values(bundleFor(language).export.scope)) {
        expect(String(value), language).not.toMatch(PRICE);
      }
    }
  });

  // Control: the gate must go red on the spellings the symbol test used to miss.
  it('recognises a price written with a currency word', () => {
    for (const planted of ['7 USD', 'USD 7', '7USD', '7 dollars', '$7', '7.99']) {
      expect(`1,274 more with Pro, ${planted}`, planted).toMatch(PRICE);
    }
    expect(bundleFor('en').export.scope.more).not.toMatch(PRICE);
  });

  it('retired the caption and the note it replaced', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      const exportBundle = bundleFor(language).export;
      expect(exportBundle.freeHint, `${language} freeHint`).toBeUndefined();
      expect(exportBundle.dialog.sampleNote, `${language} sampleNote`).toBeUndefined();
    }
  });
});
