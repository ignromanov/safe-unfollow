import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SUPPORTED_LANGUAGES } from '@/config/languages';
import {
  DEFAULT_PASS,
  PASS_PRICE_USD,
  formatPassPrice,
  isProPlan,
  resolvePlan,
} from '@/lib/export/pro-plans';

describe('export/pro-plans', () => {
  describe('resolvePlan', () => {
    beforeEach(() => {
      vi.stubEnv('VITE_DODO_PRODUCT_MONTH', 'pdt_month');
      vi.stubEnv('VITE_DODO_PRODUCT_YEAR', 'pdt_year');
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('maps the month product to month', () => {
      expect(resolvePlan('pdt_month')).toBe('month');
    });

    it('maps the year product to year', () => {
      expect(resolvePlan('pdt_year')).toBe('year');
    });

    it('maps any other product to lifetime', () => {
      expect(resolvePlan('pdt_legacy')).toBe('lifetime');
    });

    // The link opens the trimmed id (passProductId), and Dodo hands that id
    // back from activate. A pasted variable with a trailing newline must not
    // turn every pass into lifetime on the way back.
    it('maps a product id configured with stray whitespace to its pass', () => {
      vi.stubEnv('VITE_DODO_PRODUCT_MONTH', ' pdt_month\n');

      expect(resolvePlan('pdt_month')).toBe('month');
    });

    it('maps a missing product id to lifetime', () => {
      expect(resolvePlan(undefined)).toBe('lifetime');
    });

    // A preview built before the pass products exist has neither variable set.
    // Comparing undefined to undefined there would make every key a month pass.
    it('never reads an unset env var as a match', () => {
      vi.stubEnv('VITE_DODO_PRODUCT_MONTH', '');
      vi.stubEnv('VITE_DODO_PRODUCT_YEAR', '');
      expect(resolvePlan(undefined)).toBe('lifetime');
      expect(resolvePlan('')).toBe('lifetime');
    });
  });

  describe('isProPlan', () => {
    it.each(['month', 'year', 'lifetime'])('accepts %s', value => {
      expect(isProPlan(value)).toBe(true);
    });

    it.each(['weekly', 1_700_000_000_000, null, undefined])('rejects %s', value => {
      expect(isProPlan(value)).toBe(false);
    });
  });

  describe('pass prices', () => {
    it('prices the two passes in USD, one price everywhere', () => {
      expect(PASS_PRICE_USD).toEqual({ month: 7.99, year: 19.99 });
    });

    it('preselects the 30-day pass', () => {
      expect(DEFAULT_PASS).toBe('month');
    });

    it('formats the English price the way the design draws it', () => {
      expect(formatPassPrice('month', 'en')).toBe('$7.99');
      expect(formatPassPrice('year', 'en')).toBe('$19.99');
    });

    it('follows the locale for the decimal mark and keeps the dollar sign', () => {
      const ru = formatPassPrice('month', 'ru');
      expect(ru).toContain('7,99');
      expect(ru).toContain('$');
    });

    it('never prints a local currency in any supported language', () => {
      for (const language of SUPPORTED_LANGUAGES) {
        for (const plan of ['month', 'year'] as const) {
          const price = formatPassPrice(plan, language);
          expect(price, `${language} ${plan}`).toContain('$');
          expect(price, `${language} ${plan}`).not.toMatch(/Rp|₹|₱/);
        }
      }
    });

    it('falls back to English formatting for a locale Intl rejects', () => {
      expect(formatPassPrice('month', 'not a locale!')).toBe('$7.99');
    });
  });
});
