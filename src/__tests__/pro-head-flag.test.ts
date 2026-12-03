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

/** The first bare `<script>` carrying the GA4 id: the GA4 + Funding Choices bootstrap. */
function gaBootstrap(html: string): string {
  const bodies = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]);
  const found = bodies.find(body => body.includes('G-JQFNBYQQXZ'));
  if (!found) throw new Error('GA4 head bootstrap not found');
  return found;
}

describe('GA4 / Funding Choices head bootstrap under the Pro flag', () => {
  const PRODUCTION = {
    hostname: 'safeunfollow.app',
    href: 'https://safeunfollow.app/',
    pathname: '/',
  };

  function cleanGoogle(): void {
    document.getElementById('ga4-gtag-js')?.remove();
    document.getElementById('google-fc-cmp')?.remove();
    document.querySelector('iframe[name="googlefcPresent"]')?.remove();
    delete window.dataLayer;
    delete window.gtag;
  }

  beforeEach(() => {
    localStorage.clear();
    clearFlag();
    cleanGoogle();
  });

  afterEach(() => {
    clearFlag();
    cleanGoogle();
  });

  describe.each(HEAD_NAMES)('%s', head => {
    function runGa(): void {
      new Function('location', gaBootstrap(HEADS[head]))(PRODUCTION);
    }

    it('loads gtag.js and the CMP for everyone else (control)', () => {
      runGa();

      expect(document.getElementById('ga4-gtag-js')).not.toBeNull();
      expect(document.getElementById('google-fc-cmp')).not.toBeNull();
    });

    it('loads neither for a Pro owner', () => {
      window.__suPro = true;

      runGa();

      expect(document.getElementById('ga4-gtag-js')).toBeNull();
      expect(document.getElementById('google-fc-cmp')).toBeNull();
      expect(window.dataLayer).toBeUndefined();
    });
  });
});

describe('styles.css under the Pro flag', () => {
  it('hides our ad containers once the page is Pro', () => {
    const css = readFileSync(resolve(ROOT, 'src/styles.css'), 'utf-8');
    expect(css).toMatch(/html\.su-pro \[data-ad-name\]\s*\{\s*display:\s*none !important;\s*\}/);
  });

  // Both prerender their reserve outside [data-ad-name] (UploadAdSlot.tsx, HomeAdSlot.tsx). A Pro
  // owner would otherwise keep a blank box after AdSlot correctly renders nothing.
  it.each(['data-upload-ad-reserve', 'data-home-ad-reserve'])(
    'collapses the prerendered [%s] too',
    attr => {
      const css = readFileSync(resolve(ROOT, 'src/styles.css'), 'utf-8');
      expect(css).toMatch(
        new RegExp(`html\\.su-pro \\[${attr}\\][^{]*\\{\\s*display:\\s*none !important;`)
      );
    }
  );
});
