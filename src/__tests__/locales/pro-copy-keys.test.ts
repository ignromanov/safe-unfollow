import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { SUPPORTED_LANGUAGES } from '@/config/languages';

const BUNDLES = import.meta.glob<Record<string, unknown>>('../../locales/*/common.json', {
  eager: true,
  import: 'default',
});

function proOf(language: string): Record<string, unknown> {
  const entry = Object.entries(BUNDLES).find(([path]) => path.includes(`/${language}/`));
  if (!entry) throw new Error(`no common.json for ${language}`);
  return (entry[1] as { pro?: Record<string, unknown> }).pro ?? {};
}

function leaves(value: unknown, path = ''): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, item]) =>
      leaves(item, path ? `${path}.${key}` : key)
    );
  }
  return [];
}

/**
 * v1.8 · 06: the Pro header, sheet, status dialog, lapsed banner and "Remove ads"
 * link read `common.pro.*`, which loads on every page. Copy is lumen-cro's (gate
 * В4); until it lands, en and ru are drafts and the other eight carry English.
 */
describe('Pro copy keys', () => {
  const en = leaves(proOf('en'));

  it('has the Pro copy in English', () => {
    expect(en.length).toBeGreaterThan(20);
  });

  it('gives every language the same keys as English, none empty', () => {
    const keys = en.map(([key]) => key).sort();
    for (const language of SUPPORTED_LANGUAGES) {
      const own = leaves(proOf(language));
      expect(own.map(([key]) => key).sort(), language).toEqual(keys);
      for (const [key, text] of own) expect(text.trim(), `${language} pro.${key}`).not.toBe('');
    }
  });

  // Key parity cannot see a value left in English: the key exists. A screen-reader
  // user heard "Pro is on, open Your Pro" on the header chip in eight languages
  // (lumen-cro, 2026-11-30). "Pro" alone and {{placeholders}} may match English.
  it('leaves no whole English sentence in another language', () => {
    const english = new Map(en);
    for (const language of SUPPORTED_LANGUAGES.filter(l => l !== 'en')) {
      for (const [key, text] of leaves(proOf(language))) {
        const words = text
          .replace(/\{\{[^}]+\}\}/g, '')
          .replace(/\bPro\b/g, '')
          .trim();
        const isSentence = /[a-z]{2,}\s+[a-z]/i.test(words);
        expect(isSentence && text === english.get(key), `${language} pro.${key}`).toBe(false);
      }
    }
  });

  // The design rules out dates, timers and countdowns on every Pro surface, and
  // the price is a value the sheet formats, never copy.
  it('states no date, countdown or amount', () => {
    for (const language of SUPPORTED_LANGUAGES) {
      for (const [key, text] of leaves(proOf(language))) {
        expect(text, `${language} pro.${key}`).not.toMatch(/\d{4}|%|[$€£₹₱]|\bRp\b/);
      }
    }
  });

  it('hides Pro-only-for-free-readers UI before hydration for a Pro owner', () => {
    const css = readFileSync(resolve(__dirname, '../../styles.css'), 'utf8');
    expect(css).toMatch(/html\.su-pro \[data-pro-hide\]\s*\{\s*display:\s*none !important;/);
  });
});
