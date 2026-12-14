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
  it('never states a price', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      for (const value of Object.values(bundleFor(language).export.scope)) {
        expect(String(value), language).not.toMatch(/[$€£]|\d+[.,]\d{2}/);
      }
    }
  });

  it('retired the caption and the note it replaced', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      const exportBundle = bundleFor(language).export;
      expect(exportBundle.freeHint, `${language} freeHint`).toBeUndefined();
      expect(exportBundle.dialog.sampleNote, `${language} sampleNote`).toBeUndefined();
    }
  });
});
