import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { validateLicense } from '@/lib/export/license';
import { revalidateIfDue, revalidateNow, trackProVisitIfActive } from '@/lib/export/pro-validation';
import { recordProVisit } from '@/lib/stats/pro-visit';
import {
  getProPlan,
  getStoredLicense,
  isProLapsed,
  resetUnlockCache,
  resetValidationFlag,
  storeLicense,
  VALIDATION_INTERVAL_MS,
} from '@/lib/export/unlock';
import { analytics } from '@/lib/stats';

vi.mock('@/lib/export/license', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/export/license')>();
  return { ...actual, validateLicense: vi.fn() };
});

vi.mock('@/lib/stats', () => ({ analytics: { licenseRevoked: vi.fn() } }));

vi.mock('@/lib/stats/pro-visit', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/stats/pro-visit')>();
  return { ...actual, recordProVisit: vi.fn() };
});

describe('export/pro-validation', () => {
  const KEY = '38b1460a-5104-4067-a91d-77b872934d51';
  const INSTANCE = 'f90ec370-fd83-46a5-8bbd-44a241e78665';

  beforeEach(() => {
    localStorage.clear();
    resetUnlockCache();
    resetValidationFlag();
    vi.clearAllMocks();
    vi.stubEnv('VITE_DODO_CHECKOUT_URL', 'https://checkout.dodopayments.com/buy/pdt_x');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const storeDue = (plan: 'month' | 'year' = 'month'): void => {
    storeLicense(KEY, INSTANCE, plan, Date.now() - VALIDATION_INTERVAL_MS);
  };

  it('does nothing without a stored license', async () => {
    await revalidateIfDue();

    expect(validateLicense).not.toHaveBeenCalled();
  });

  it('does nothing when the feature is not configured', async () => {
    storeDue();
    vi.stubEnv('VITE_DODO_CHECKOUT_URL', '');

    await revalidateIfDue();

    expect(validateLicense).not.toHaveBeenCalled();
  });

  it('does not validate a license checked less than a day ago', async () => {
    storeLicense(KEY, INSTANCE, 'month', Date.now());

    await revalidateIfDue();

    expect(validateLicense).not.toHaveBeenCalled();
  });

  it('refreshes validatedAt and keeps the plan on a valid answer', async () => {
    storeDue('year');
    const before = getStoredLicense()?.validatedAt ?? 0;
    vi.mocked(validateLicense).mockResolvedValue({ ok: true });

    await revalidateIfDue();

    expect(validateLicense).toHaveBeenCalledWith(KEY, INSTANCE);
    expect(getStoredLicense()?.validatedAt).toBeGreaterThan(before);
    expect(getProPlan()).toBe('year');
  });

  it.each(['invalid', 'disabled', 'not_found'] as const)(
    'clears the license and marks the lapse on %s',
    async reason => {
      storeDue();
      vi.mocked(validateLicense).mockResolvedValue({ ok: false, reason });

      await revalidateIfDue();

      expect(getStoredLicense()).toBeNull();
      expect(isProLapsed()).toBe(true);
      expect(analytics.licenseRevoked).toHaveBeenCalledTimes(1);
    }
  );

  it.each(['network', 'unknown'] as const)('keeps the license on %s', async reason => {
    storeDue();
    vi.mocked(validateLicense).mockResolvedValue({ ok: false, reason });

    await revalidateIfDue();

    expect(getStoredLicense()).not.toBeNull();
    expect(isProLapsed()).toBe(false);
    expect(analytics.licenseRevoked).not.toHaveBeenCalled();
  });

  // Final review I1: Layout checks the stored key while the checkout return activates a
  // new one. A late valid:false for the old key must not delete the key just bought.
  it('ignores a verdict for a license that was replaced while validating', async () => {
    storeDue();
    let resolveValidate: (result: { ok: false; reason: 'invalid' }) => void = () => {};
    vi.mocked(validateLicense).mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveValidate = resolve;
        })
    );

    const pending = revalidateIfDue();
    storeLicense(
      '9f6c5b2a-1234-4d5e-8f9a-0b1c2d3e4f5a',
      'a1b2c3d4-5e6f-4789-9abc-def012345678',
      'year'
    );
    resolveValidate({ ok: false, reason: 'invalid' });
    await pending;

    expect(getStoredLicense()?.key).toBe('9f6c5b2a-1234-4d5e-8f9a-0b1c2d3e4f5a');
    expect(isProLapsed()).toBe(false);
    expect(analytics.licenseRevoked).not.toHaveBeenCalled();
  });

  it('validates at most once per session', async () => {
    // A pre-v1.8 record has no validatedAt, so it is due at once.
    localStorage.setItem('su-pro-export', JSON.stringify({ v: 1, key: KEY, instanceId: INSTANCE }));
    resetUnlockCache();
    vi.mocked(validateLicense).mockResolvedValue({ ok: false, reason: 'network' });

    await revalidateIfDue();
    await revalidateIfDue();

    expect(validateLicense).toHaveBeenCalledTimes(1);
  });

  describe('trackProVisitIfActive', () => {
    it('counts a visit with the active pass', () => {
      storeLicense(KEY, INSTANCE, 'year');

      trackProVisitIfActive();

      expect(vi.mocked(recordProVisit)).toHaveBeenCalledWith('year');
    });

    it('names a pre-v1.8 record lifetime', () => {
      storeLicense(KEY, INSTANCE);

      trackProVisitIfActive();

      expect(vi.mocked(recordProVisit)).toHaveBeenCalledWith('lifetime');
    });

    it('counts nothing without a license', () => {
      trackProVisitIfActive();

      expect(vi.mocked(recordProVisit)).not.toHaveBeenCalled();
    });

    // The order Layout runs them in: a key that validate just ended is not a Pro visit.
    it('counts nothing after the daily check ended the license', async () => {
      storeDue('month');
      vi.mocked(validateLicense).mockResolvedValue({ ok: false, reason: 'invalid' });

      await revalidateIfDue();
      trackProVisitIfActive();

      expect(vi.mocked(recordProVisit)).not.toHaveBeenCalled();
    });

    // velum-cdpo В2 §2: the visit clock is about a Pro browser; once Pro ends it goes too.
    it('forgets the last Pro visit when the daily check ends the license', async () => {
      storeDue('month');
      localStorage.setItem('su-pro-last-visit', String(Date.now()));
      vi.mocked(validateLicense).mockResolvedValue({ ok: false, reason: 'invalid' });

      await revalidateIfDue();

      expect(localStorage.getItem('su-pro-last-visit')).toBeNull();
    });

    it('keeps the last Pro visit when the check only failed to reach Dodo', async () => {
      storeDue('month');
      localStorage.setItem('su-pro-last-visit', '123');
      vi.mocked(validateLicense).mockResolvedValue({ ok: false, reason: 'network' });

      await revalidateIfDue();

      expect(localStorage.getItem('su-pro-last-visit')).toBe('123');
    });
  });

  // v1.8 · 06: opening "Your Pro" checks the key there and then, whatever the
  // daily schedule says, and tells the dialog what it found.
  describe('revalidateNow', () => {
    it('checks a key validated a moment ago, and reports it valid', async () => {
      storeLicense(KEY, INSTANCE, 'month', Date.now());
      vi.mocked(validateLicense).mockResolvedValue({ ok: true });

      await expect(revalidateNow()).resolves.toBe('valid');
      expect(validateLicense).toHaveBeenCalledWith(KEY, INSTANCE);
    });

    it('ends the license on an explicit negative, and reports it revoked', async () => {
      storeLicense(KEY, INSTANCE, 'month', Date.now());
      vi.mocked(validateLicense).mockResolvedValue({ ok: false, reason: 'invalid' });

      await expect(revalidateNow()).resolves.toBe('revoked');
      expect(getStoredLicense()).toBeNull();
      expect(isProLapsed()).toBe(true);
    });

    it('keeps the license when Dodo cannot be reached', async () => {
      storeLicense(KEY, INSTANCE, 'month', Date.now());
      vi.mocked(validateLicense).mockResolvedValue({ ok: false, reason: 'network' });

      await expect(revalidateNow()).resolves.toBe('unchecked');
      expect(getStoredLicense()?.key).toBe(KEY);
    });

    // "Your Pro" can open while Layout's daily check is still out: one request serves both.
    it('shares one request with a check already in flight', async () => {
      storeDue();
      let answer: (result: { ok: true }) => void = () => {};
      vi.mocked(validateLicense).mockReturnValue(
        new Promise(resolve => {
          answer = resolve;
        })
      );

      const daily = revalidateIfDue();
      const opened = revalidateNow();
      answer({ ok: true });

      await expect(opened).resolves.toBe('valid');
      await daily;
      expect(validateLicense).toHaveBeenCalledTimes(1);
    });

    it('asks nothing without a stored license', async () => {
      await expect(revalidateNow()).resolves.toBe('unchecked');
      expect(validateLicense).not.toHaveBeenCalled();
    });
  });
});
