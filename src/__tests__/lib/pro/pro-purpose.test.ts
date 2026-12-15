import { describe, expect, it } from 'vitest';

import { SUPPORTED_LANGUAGES } from '@/config/languages';
import { PRO_SHEET_SOURCES } from '@/lib/export/pro-plans';
import { HANDOFF_KEY, proPurposeOf, type ProPurpose } from '@/lib/pro/pro-purpose';

const PURPOSES = ['export', 'ads', 'cleanup', 'general'] as const satisfies readonly ProPurpose[];

const COMMON = import.meta.glob<Record<string, any>>('../../../locales/*/common.json', {
  eager: true,
  import: 'default',
});
const RESULTS = import.meta.glob<Record<string, any>>('../../../locales/*/results.json', {
  eager: true,
  import: 'default',
});

function bundle(all: Record<string, Record<string, any>>, language: string): Record<string, any> {
  const entry = Object.entries(all).find(([path]) => path.includes(`/${language}/`));
  if (!entry) throw new Error(`no bundle for ${language}`);
  return entry[1];
}

describe('proPurposeOf', () => {
  it('maps every sheet source to a purpose', () => {
    for (const source of PRO_SHEET_SOURCES) {
      expect(PURPOSES).toContain(proPurposeOf(source));
    }
  });

  it('keeps the three named purposes and falls back to general', () => {
    expect(proPurposeOf('export')).toBe('export');
    expect(proPurposeOf('ads')).toBe('ads');
    expect(proPurposeOf('quota')).toBe('cleanup');
    expect(proPurposeOf('header')).toBe('general');
    expect(proPurposeOf(null)).toBe('general');
    expect(proPurposeOf(undefined)).toBe('general');
  });
});

describe('purpose copy in every locale', () => {
  it.each(SUPPORTED_LANGUAGES)(
    '%s words the handoff and the success card for each purpose',
    language => {
      const handoff = bundle(COMMON, language).pro.sheet.handoff;
      const successBody = bundle(RESULTS, language).export.license.successBody;
      for (const purpose of PURPOSES) {
        // Read through HANDOFF_KEY: ads and general share the export line by design.
        const handoffLeaf = HANDOFF_KEY[purpose].split('.').pop() as string;
        expect(handoff[handoffLeaf], HANDOFF_KEY[purpose]).toEqual(expect.any(String));
        expect(handoff[handoffLeaf].trim()).not.toBe('');
        expect(successBody[purpose], `export.license.successBody.${purpose}`).toEqual(
          expect.any(String)
        );
        expect(successBody[purpose].trim()).not.toBe('');
      }
    }
  );
});
