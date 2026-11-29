import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { isProPlan, resolvePlan } from '@/lib/export/pro-plans';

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
});
