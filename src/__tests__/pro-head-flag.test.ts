import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OFFLINE_GRACE_MS, isProActive, resetUnlockCache } from '@/lib/export/unlock';

/**
 * The Pro flag script in `<head>` (task 08) runs before the bundle and decides, on its own copy of
 * the rule, whether GA4, Funding Choices and AdSense may load. `isProActive()` is the rule the app
 * uses everywhere else. Two copies of one rule drift silently, so every fixture is run through both
 * — and through both heads, because `/docs/*` is a Jekyll layout carrying its own copy.
 */
const ROOT = resolve(__dirname, '../..');
const HEADS = {
  'index.html': readFileSync(resolve(ROOT, 'index.html'), 'utf-8'),
  'docs/_layouts/default.html': readFileSync(resolve(ROOT, 'docs/_layouts/default.html'), 'utf-8'),
} as const;
type Head = keyof typeof HEADS;
const HEAD_NAMES = Object.keys(HEADS) as Head[];

/** The body of `<script id="…">` in a page. */
function inlineScriptById(html: string, id: string): string {
  const match = html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)<\\/script>`));
  if (!match) throw new Error(`${id} script not found`);
  return match[1];
}

const NOW = Date.UTC(2026, 11, 1, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;
const STORAGE_KEY = 'su-pro-export';

function record(extra: Record<string, unknown> = {}): string {
  return JSON.stringify({ v: 1, key: 'KEY', instanceId: 'INSTANCE', ...extra });
}

const FIXTURES: Array<[string, string | null, boolean]> = [
  ['no record', null, false],
  ['a pre-v1.8 record without validatedAt', record(), true],
  ['validated 6 days ago', record({ validatedAt: NOW - 6 * DAY }), true],
  [
    'validated exactly OFFLINE_GRACE_MS ago (inclusive)',
    record({ validatedAt: NOW - OFFLINE_GRACE_MS }),
    true,
  ],
  [
    'validated OFFLINE_GRACE_MS + 1 ms ago',
    record({ validatedAt: NOW - OFFLINE_GRACE_MS - 1 }),
    false,
  ],
  ['validatedAt in the future (clock ran fast)', record({ validatedAt: NOW + DAY }), true],
  ['validatedAt stored as a string', record({ validatedAt: '123' }), true],
  ['broken JSON', '{', false],
  ["the pre-license '1' flag", '1', false],
  ['a record without a key', JSON.stringify({ v: 1, instanceId: 'INSTANCE' }), false],
];

function clearFlag(): void {
  document.documentElement.classList.remove('su-pro');
  delete window.__suPro;
}

function runFlag(head: Head): void {
  new Function(inlineScriptById(HEADS[head], 'su-pro-flag'))();
}

function headSaysPro(): boolean {
  const hasClass = document.documentElement.classList.contains('su-pro');
  const hasGlobal = window.__suPro === true;
  expect(hasClass, 'class and global must agree').toBe(hasGlobal);
  return hasClass;
}

describe('Pro flag in <head>', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    localStorage.clear();
    resetUnlockCache();
    clearFlag();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
    resetUnlockCache();
    clearFlag();
  });

  describe.each(HEAD_NAMES)('%s', head => {
    it.each(FIXTURES)('%s → Pro: %s, the same as isProActive()', (_name, raw, expected) => {
      if (raw !== null) localStorage.setItem(STORAGE_KEY, raw);

      runFlag(head);

      expect(headSaysPro()).toBe(expected);
      expect(isProActive(NOW)).toBe(expected);
    });

    it('does not throw when storage throws, and is not Pro', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('denied');
      });

      expect(() => runFlag(head)).not.toThrow();
      expect(headSaysPro()).toBe(false);
    });

    it('runs before the GA4 bootstrap', () => {
      const html = HEADS[head];
      expect(html.indexOf('id="su-pro-flag"')).toBeGreaterThan(-1);
      expect(html.indexOf('id="su-pro-flag"')).toBeLessThan(html.indexOf('G-JQFNBYQQXZ'));
    });
  });

  it('both heads carry the same script', () => {
    expect(inlineScriptById(HEADS['docs/_layouts/default.html'], 'su-pro-flag').trim()).toBe(
      inlineScriptById(HEADS['index.html'], 'su-pro-flag').trim()
    );
  });

  it('writes the grace window as the literal OFFLINE_GRACE_MS', () => {
    expect(inlineScriptById(HEADS['index.html'], 'su-pro-flag')).toContain(
      String(OFFLINE_GRACE_MS)
    );
  });
});
