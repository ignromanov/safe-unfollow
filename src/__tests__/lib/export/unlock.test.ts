import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyProNow,
  buildCheckoutUrl,
  clearLicense,
  consumeLicenseParam,
  getCheckoutUrl,
  getCustomerPortalUrl,
  dismissProLapsed,
  getProPlan,
  getStoredLicense,
  isExportFeatureEnabled,
  isExportUnlocked,
  isOfflineGraceExpired,
  isProActive,
  isProLapsed,
  markValidatedThisSession,
  needsDailyValidation,
  OFFLINE_GRACE_MS,
  recordValidationSuccess,
  resetUnlockCache,
  resetValidationFlag,
  shouldValidateThisSession,
  storeLicense,
  stripCheckoutReturnParams,
  subscribeUnlock,
  VALIDATION_INTERVAL_MS,
} from '@/lib/export/unlock';

describe('export/unlock', () => {
  const KEY = '38b1460a-5104-4067-a91d-77b872934d51';
  const INSTANCE = 'f90ec370-fd83-46a5-8bbd-44a241e78665';

  beforeEach(() => {
    localStorage.clear();
    // The unlock flag is memoized in-module (storage reads are synchronous and
    // hot), so clearing localStorage alone would leave a stale snapshot behind.
    resetUnlockCache();
    resetValidationFlag();
    window.history.replaceState({}, '', '/results');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    // The checkout-URL cases spy on `Intl.DateTimeFormat` and `window.innerWidth`.
    // Both are globals every later case reads, so a leaked spy would give some
    // unrelated test a phantom timezone.
    vi.restoreAllMocks();
  });

  describe('isExportFeatureEnabled', () => {
    it('should be false when VITE_DODO_CHECKOUT_URL is not set', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', '');
      expect(isExportFeatureEnabled()).toBe(false);
    });

    it('should be true for a recognised live checkout URL', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', 'https://checkout.dodopayments.com/buy/pdt_x');
      expect(isExportFeatureEnabled()).toBe(true);
    });

    it('should be true for a recognised test checkout URL', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', 'https://test.checkout.dodopayments.com/buy/pdt_x');
      expect(isExportFeatureEnabled()).toBe(true);
    });

    it('should be false for a short link, whose mode cannot be known', () => {
      // dodo.pe short links 301 to either mode and their hostname says which
      // one only after a redirect we are not going to follow at runtime. If we
      // cannot tell which mode the buyer will pay in, we must not take the
      // money: the key they get back would be rejected by the other host.
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', 'https://dodo.pe/vb124ghir3');
      expect(isExportFeatureEnabled()).toBe(false);
    });

    it('should be false for a checkout URL on some other host', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', 'https://checkout.example/buy');
      expect(isExportFeatureEnabled()).toBe(false);
    });
  });

  describe('getCheckoutUrl', () => {
    it('should return null when not configured', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', '');
      expect(getCheckoutUrl()).toBeNull();
    });

    it('should return the configured URL', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', 'https://checkout.example/buy');
      expect(getCheckoutUrl()).toBe('https://checkout.example/buy');
    });
  });

  describe('buildCheckoutUrl', () => {
    const CHECKOUT = 'https://test.checkout.dodopayments.com/buy/pdt_x';

    beforeEach(() => {
      vi.stubEnv('VITE_DODO_PRODUCT_MONTH', 'pdt_month');
      vi.stubEnv('VITE_DODO_PRODUCT_YEAR', 'pdt_year');
    });

    // The link is the pass's own product. The configured URL names the host,
    // and so test or live mode; the product comes from the same variable
    // resolvePlan reads, so the link and the plan label cannot disagree.
    it('should open the product of the pass the reader chose', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', CHECKOUT);

      const month = new URL(buildCheckoutUrl('en', 'month') ?? '');
      const year = new URL(buildCheckoutUrl('en', 'year') ?? '');

      expect(month.origin).toBe('https://test.checkout.dodopayments.com');
      expect(month.pathname).toBe('/buy/pdt_month');
      expect(year.pathname).toBe('/buy/pdt_year');
    });

    it('should name the pass in the metadata', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', CHECKOUT);

      expect(new URL(buildCheckoutUrl('en', 'month') ?? '').searchParams.get('metadata_plan')).toBe(
        'month'
      );
      expect(new URL(buildCheckoutUrl('en', 'year') ?? '').searchParams.get('metadata_plan')).toBe(
        'year'
      );
    });

    // One price everywhere: the language changes the metadata, never the product.
    it('should open the same product in every language', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', CHECKOUT);

      const ru = new URL(buildCheckoutUrl('ru', 'year') ?? '');
      const id = new URL(buildCheckoutUrl('id', 'year') ?? '');

      expect(ru.pathname).toBe(id.pathname);
    });

    // Never the configured link as a fallback: that link is the pre-v1.8 $7
    // product, and opening it under a "$7.99 for 30 days" label sells the
    // wrong thing. CI builds with only VITE_DODO_CHECKOUT_URL set, which is
    // exactly this case.
    it('should return null when the pass has no product configured', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', CHECKOUT);
      vi.stubEnv('VITE_DODO_PRODUCT_YEAR', '');

      expect(buildCheckoutUrl('en', 'year')).toBeNull();
      expect(buildCheckoutUrl('en', 'month')).not.toBeNull();
    });

    it('should attach the current page as the return address', () => {
      // Without redirect_url Dodo keeps the buyer on its own status page and
      // the key never reaches us — observed on a real test purchase.
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', CHECKOUT);
      window.history.replaceState({}, '', '/results');

      const built = new URL(buildCheckoutUrl('en', 'month') ?? '');

      expect(built.searchParams.get('redirect_url')).toBe(`${window.location.origin}/results`);
    });

    it('should return the buyer to the language they bought in', () => {
      // Built from the live path rather than a configured constant, so a
      // Russian buyer lands on /ru/results instead of bouncing through the
      // language redirect with their key in tow.
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', CHECKOUT);
      window.history.replaceState({}, '', '/ru/results');

      const built = new URL(buildCheckoutUrl('en', 'month') ?? '');

      expect(built.searchParams.get('redirect_url')).toBe(`${window.location.origin}/ru/results`);
    });

    it('should carry nothing from the configured URL but its host', () => {
      // The dashboard hands out links with redirect_url pre-filled to the
      // production host. Kept as-is, no preview deploy or localhost could ever
      // complete a purchase loop.
      vi.stubEnv(
        'VITE_DODO_CHECKOUT_URL',
        `${CHECKOUT}?quantity=1&redirect_url=https://safeunfollow.app/results`
      );
      window.history.replaceState({}, '', '/results');

      const built = new URL(buildCheckoutUrl('en', 'month') ?? '');

      expect(built.searchParams.getAll('redirect_url')).toEqual([
        `${window.location.origin}/results`,
      ]);
      expect(built.searchParams.has('quantity')).toBe(false);
    });

    it('should return null when checkout is not configured', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', '');

      expect(buildCheckoutUrl('en', 'month')).toBeNull();
    });

    /** What the browser reports as its timezone — the only country signal we take. */
    function stubTimeZone(timeZone: string): void {
      vi.spyOn(Intl, 'DateTimeFormat').mockReturnValue({
        resolvedOptions: () => ({ timeZone }),
      } as unknown as Intl.DateTimeFormat);
    }

    function stubViewportWidth(width: number): void {
      vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(width);
    }

    // The prefill Adaptive Currency reads to show the buyer their own currency.
    it('should prefill the country the timezone resolves to', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', CHECKOUT);
      stubTimeZone('Asia/Jakarta');

      const built = new URL(buildCheckoutUrl('id', 'month') ?? '');

      expect(built.searchParams.get('country')).toBe('ID');
    });

    // Omitted, not sent empty. An absent parameter is what lets the processor
    // fall back to its own detection; `country=` would override it with
    // nothing, which is worse than never having asked.
    it('should omit the country outside the prefilled markets', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', CHECKOUT);
      stubTimeZone('Europe/Berlin');

      const built = new URL(buildCheckoutUrl('de', 'month') ?? '');

      expect(built.searchParams.has('country')).toBe(false);
    });

    // A prefill, never `disableCountry`. An Indonesian speaker in the
    // Netherlands has to be able to correct it — a locked field would bill
    // them in a currency they cannot change.
    it('should leave the country field correctable', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', CHECKOUT);
      stubTimeZone('Asia/Manila');

      const built = new URL(buildCheckoutUrl('en', 'month') ?? '');

      expect(built.searchParams.has('disableCountry')).toBe(false);
    });

    // We run no discount codes. The field is pure friction on the one form
    // where 69% of arrivals leave before choosing a payment method at all.
    it('should hide the discount field and enable single page checkout', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', CHECKOUT);

      const built = new URL(buildCheckoutUrl('en', 'month') ?? '');

      expect(built.searchParams.get('showDiscounts')).toBe('false');
      expect(built.searchParams.get('singlePage')).toBe('true');
    });

    // The join our funnel has never had: every settled and failed payment so
    // far has been unattributable to the paywall view that produced it, which
    // is why "mobile: 303 views, 0 sales" is a fact with no cause attached.
    // These are the same two dimensions `checkout_start` already carries, so
    // the two sides of the funnel can be lined up on equal terms.
    it('should carry the device and locale as metadata', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', CHECKOUT);
      stubViewportWidth(390);

      const built = new URL(buildCheckoutUrl('id', 'month') ?? '');

      expect(built.searchParams.get('metadata_device')).toBe('mobile');
      expect(built.searchParams.get('metadata_locale')).toBe('id');
    });

    // Stated as an absence because that is the only shape that fails when the
    // field comes back. A row count is derived from the reader's export and
    // would land on a record carrying their email and card country, so it is
    // ruled off this link (GH#176, velum-cdpo 2026-09-03) — and the ruling has
    // to outlive the memory of whoever removed it. `checkout_start` still
    // carries the count on our own side, which is where the size question is
    // answered.
    it('should send no row count, and nothing else derived from the export', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', CHECKOUT);

      const built = new URL(buildCheckoutUrl('id', 'year') ?? '');

      // An allow-list rather than an exact set: `country` is omitted when the
      // time zone resolves to no prefilled market, so an equality assertion would
      // pin the test to the runner's zone instead of to the rule.
      const allowed = [
        'country',
        'metadata_device',
        'metadata_locale',
        'metadata_plan',
        'redirect_url',
        'showDiscounts',
        'singlePage',
      ];
      const sent = [...built.searchParams.keys()];

      expect(sent).not.toContain('metadata_rows');
      expect(sent.filter(key => !allowed.includes(key))).toEqual([]);
    });

    it('should call a wide viewport desktop', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', CHECKOUT);
      stubViewportWidth(1280);

      const built = new URL(buildCheckoutUrl('en', 'month') ?? '');

      expect(built.searchParams.get('metadata_device')).toBe('desktop');
    });

    // None of the above may cost us the return address. A malformed configured
    // value returns null (no checkout beats the wrong product), and the
    // parameter that carries the licence key home is the one thing whose loss
    // is unrecoverable — the buyer pays and never gets the file.
    it('should keep the return address alongside the new parameters', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', CHECKOUT);
      stubTimeZone('Asia/Kolkata');
      window.history.replaceState({}, '', '/ru/results');

      const built = new URL(buildCheckoutUrl('ru', 'month') ?? '');

      expect(built.searchParams.get('redirect_url')).toBe(`${window.location.origin}/ru/results`);
      expect(built.searchParams.get('country')).toBe('IN');
    });
  });

  describe('storeLicense / getStoredLicense / isExportUnlocked', () => {
    it('should be locked by default', () => {
      expect(isExportUnlocked()).toBe(false);
      expect(getStoredLicense()).toBeNull();
    });

    it('should unlock after storing a license', () => {
      storeLicense(KEY, INSTANCE);

      expect(isExportUnlocked()).toBe(true);
      expect(getStoredLicense()).toEqual({
        v: 1,
        key: KEY,
        instanceId: INSTANCE,
        validatedAt: expect.any(Number),
      });
    });

    it('should lock again after clearLicense', () => {
      storeLicense(KEY, INSTANCE);
      clearLicense();

      expect(isExportUnlocked()).toBe(false);
      expect(getStoredLicense()).toBeNull();
    });

    it('should treat the legacy "1" flag as locked', () => {
      localStorage.setItem('su-pro-export', '1');
      resetUnlockCache();

      expect(isExportUnlocked()).toBe(false);
    });

    it('should treat a malformed entry as locked', () => {
      localStorage.setItem('su-pro-export', '{"v":1,"key":"only-a-key"}');
      resetUnlockCache();

      expect(isExportUnlocked()).toBe(false);
    });

    it('should notify subscribers when a license is stored', () => {
      const listener = vi.fn();
      subscribeUnlock(listener);

      storeLicense(KEY, INSTANCE);

      expect(listener).toHaveBeenCalled();
    });

    it('should notify subscribers when the license is cleared', () => {
      storeLicense(KEY, INSTANCE);
      const listener = vi.fn();
      subscribeUnlock(listener);

      clearLicense();

      expect(listener).toHaveBeenCalled();
    });
  });

  describe('consumeLicenseParam', () => {
    it('should return null when the param is absent', () => {
      window.history.replaceState({}, '', '/results');

      expect(consumeLicenseParam()).toBeNull();
    });

    it('should return the key and strip the param', () => {
      window.history.replaceState({}, '', `/results?license_key=${KEY}`);

      expect(consumeLicenseParam()).toBe(KEY);
      expect(window.location.search).toBe('');
    });

    it('should preserve unrelated params while stripping the key', () => {
      window.history.replaceState({}, '', `/results?utm_source=email&license_key=${KEY}`);

      expect(consumeLicenseParam()).toBe(KEY);
      expect(window.location.search).toBe('?utm_source=email');
    });

    it('should strip the buyer email and payment id the redirect carries', () => {
      // Dodo appends payment_id, status and email alongside the key. Only the
      // key is ours to use; the rest is the buyer's identity, and leaving it in
      // the URL would hand it to history, the referrer, and the Umami pageview
      // on a site whose entire promise is that nothing personal leaves the
      // device.
      window.history.replaceState(
        {},
        '',
        `/results?payment_id=pay_abc&status=succeeded&license_key=${KEY}&email=buyer%40example.com`
      );

      expect(consumeLicenseParam()).toBe(KEY);
      expect(window.location.search).toBe('');
    });

    it('should strip the checkout params even when no key came back', () => {
      // A product misconfiguration delivers a payment without a license. The
      // email must not survive that path either.
      window.history.replaceState({}, '', '/results?payment_id=pay_abc&email=buyer%40example.com');

      expect(consumeLicenseParam()).toBeNull();
      expect(window.location.search).toBe('');
    });

    it('should handle a real Dodo return URL, captured from a test purchase', () => {
      // The only assertion in this file built from an observed transaction
      // rather than from reading the docs. Recorded 2026-08-08, test mode,
      // payment pay_0NkvPGIP0zCPcXtVGqc76 — param names, their order, the
      // percent-encoded email and the language-prefixed path are all exactly
      // as Dodo delivered them. The key is a UUID v4, which is what Dodo
      // auto-generates; the docs' LK-001 / PRO-AAAA examples are imported
      // keys, which is why isLicenseKeyFormat stays permissive.
      window.history.replaceState(
        {},
        '',
        '/ru/results?payment_id=pay_0NkvPGIP0zCPcXtVGqc76&status=succeeded' +
          '&license_key=7209f960-d2f9-4d23-ab81-2f251ea8e70b&email=test%40test.com'
      );

      expect(consumeLicenseParam()).toBe('7209f960-d2f9-4d23-ab81-2f251ea8e70b');
      expect(window.location.search).toBe('');
      expect(window.location.pathname).toBe('/ru/results');
    });

    it('should take the first key when the redirect carries several', () => {
      // Dodo comma-joins keys when a purchase grants more than one. One product
      // grants one, but a second entitlement added later would silently pass a
      // two-key string to activate and fail with a 404 nobody could explain.
      window.history.replaceState({}, '', `/results?license_key=${KEY},SECOND-KEY-0002`);

      expect(consumeLicenseParam()).toBe(KEY);
    });

    it('should not store anything by itself', () => {
      window.history.replaceState({}, '', `/results?license_key=${KEY}`);

      consumeLicenseParam();

      expect(isExportUnlocked()).toBe(false);
    });

    it('should be idempotent: a second call finds nothing left to consume', () => {
      // Guards the invariant Critical 2's stored-license check depends on —
      // the param must not still be readable after Layout's first render
      // consumes it, or a re-render could hand the key to activation again.
      window.history.replaceState({}, '', `/results?license_key=${KEY}`);

      expect(consumeLicenseParam()).toBe(KEY);
      expect(consumeLicenseParam()).toBeNull();
    });
  });

  // GH#312: main.tsx strips before the router and the Umami tracker exist, and
  // Layout reads the key afterwards from memory, not from the URL.
  describe('stripCheckoutReturnParams', () => {
    // The held key is module state; a case that only strips must not hand it to the next.
    afterEach(() => {
      consumeLicenseParam();
    });

    it('should strip the whole checkout return and keep unrelated params', () => {
      window.history.replaceState(
        {},
        '',
        `/results?utm_source=email&license_key=${KEY}&payment_id=pay_FAKE&status=succeeded&email=buyer%40example.invalid`
      );

      stripCheckoutReturnParams();

      expect(window.location.search).toBe('?utm_source=email');
    });

    it('should hold the key for consumeLicenseParam once the URL is already clean', () => {
      window.history.replaceState({}, '', `/results?license_key=${KEY}`);

      stripCheckoutReturnParams();
      expect(window.location.search).toBe('');

      expect(consumeLicenseParam()).toBe(KEY);
      expect(consumeLicenseParam()).toBeNull();
    });

    it('should hold an empty key as empty, for Layout to refuse', () => {
      window.history.replaceState({}, '', '/results?license_key=');

      stripCheckoutReturnParams();

      expect(consumeLicenseParam()).toBe('');
    });

    // v1.8 · 06: the header chip loops from first paint while a returning buyer's
    // key is confirmed; Layout or LicenseDialog clears it.
    it('should start the header chip checking when it holds a key', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', 'https://checkout.dodopayments.com/buy/pdt_x');
      document.documentElement.classList.remove('su-pro-checking');
      window.history.replaceState({}, '', `/results?license_key=${KEY}`);

      stripCheckoutReturnParams();

      expect(document.documentElement.classList.contains('su-pro-checking')).toBe(true);
      document.documentElement.classList.remove('su-pro-checking');
      vi.unstubAllEnvs();
    });

    it('should not start it for an empty key or with no checkout configured', () => {
      document.documentElement.classList.remove('su-pro-checking');
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', 'https://checkout.dodopayments.com/buy/pdt_x');
      window.history.replaceState({}, '', '/results?license_key=%20');
      stripCheckoutReturnParams();
      consumeLicenseParam();

      vi.stubEnv('VITE_DODO_CHECKOUT_URL', '');
      window.history.replaceState({}, '', `/results?license_key=${KEY}`);
      stripCheckoutReturnParams();

      expect(document.documentElement.classList.contains('su-pro-checking')).toBe(false);
      vi.unstubAllEnvs();
    });

    it('should hold nothing when the return carried no key', () => {
      window.history.replaceState({}, '', '/results?payment_id=pay_FAKE&status=failed');

      stripCheckoutReturnParams();

      expect(window.location.search).toBe('');
      expect(consumeLicenseParam()).toBeNull();
    });

    it('should not store anything by itself', () => {
      window.history.replaceState({}, '', `/results?license_key=${KEY}`);

      stripCheckoutReturnParams();

      expect(isExportUnlocked()).toBe(false);
    });

    // F4 (velum-cdpo, 2026-11-30): the held key lived in memory only, and the URL was already
    // clean, so a stale-chunk reload before activation lost it and only the receipt email could
    // recover the purchase. One sessionStorage item, the key alone, until activation settles.
    describe('the pending key a reload must not lose', () => {
      const PENDING = 'su-pro-pending-key';

      beforeEach(() => {
        sessionStorage.clear();
        vi.stubEnv('VITE_DODO_CHECKOUT_URL', 'https://checkout.dodopayments.com/buy/pdt_x');
      });

      afterEach(() => {
        sessionStorage.clear();
        document.documentElement.classList.remove('su-pro-checking');
      });

      it('should keep the key alone in this tab, with nothing left in the URL or localStorage', () => {
        window.history.replaceState(
          {},
          '',
          `/results?license_key=${KEY}&payment_id=pay_FAKE&email=buyer%40example.invalid`
        );

        stripCheckoutReturnParams();

        expect(window.location.search).toBe('');
        expect(sessionStorage.length).toBe(1);
        expect(sessionStorage.getItem(PENDING)).toBe(KEY);
        for (let i = 0; i < localStorage.length; i++) {
          expect(localStorage.getItem(localStorage.key(i) ?? '')).not.toContain(KEY);
        }
      });

      it('should hand the key to the page a reload produces', async () => {
        window.history.replaceState({}, '', `/results?license_key=${KEY}`);
        stripCheckoutReturnParams();

        vi.resetModules();
        const reloaded = await import('@/lib/export/unlock');
        reloaded.stripCheckoutReturnParams();

        expect(reloaded.consumeLicenseParam()).toBe(KEY);
      });

      it('should read it once per page, so a remounted Layout cannot activate twice', async () => {
        window.history.replaceState({}, '', `/results?license_key=${KEY}`);
        stripCheckoutReturnParams();

        vi.resetModules();
        const reloaded = await import('@/lib/export/unlock');

        expect(reloaded.consumeLicenseParam()).toBe(KEY);
        expect(reloaded.consumeLicenseParam()).toBeNull();
        // Reading is not settling: only the activation's outcome removes it.
        expect(sessionStorage.getItem(PENDING)).toBe(KEY);
      });

      it('should write nothing for an empty key or with no checkout configured', () => {
        window.history.replaceState({}, '', '/results?license_key=%20');
        stripCheckoutReturnParams();
        consumeLicenseParam();

        vi.stubEnv('VITE_DODO_CHECKOUT_URL', '');
        window.history.replaceState({}, '', `/results?license_key=${KEY}`);
        stripCheckoutReturnParams();

        expect(sessionStorage.getItem(PENDING)).toBeNull();
      });
    });
  });

  describe('shouldValidateThisSession', () => {
    it('should be true before the first validation', () => {
      expect(shouldValidateThisSession()).toBe(true);
    });

    it('should be false once marked', () => {
      markValidatedThisSession();

      expect(shouldValidateThisSession()).toBe(false);
    });
  });

  describe('subscribeUnlock', () => {
    it('should notify subscribers when the license is stored', () => {
      const listener = vi.fn();
      subscribeUnlock(listener);

      storeLicense(KEY, INSTANCE);

      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('should stop notifying after the returned unsubscribe is called', () => {
      const listener = vi.fn();
      const unsubscribe = subscribeUnlock(listener);

      unsubscribe();
      storeLicense(KEY, INSTANCE);

      expect(listener).not.toHaveBeenCalled();
    });

    it('should expose the fresh value to subscribers, not a stale cached one', () => {
      let seen: boolean | null = null;
      subscribeUnlock(() => {
        seen = isExportUnlocked();
      });

      storeLicense(KEY, INSTANCE);

      expect(seen).toBe(true);
    });
  });

  describe('daily validation & 7-day offline grace (v1.8 task 03)', () => {
    const T0 = 1_700_000_000_000;

    it('persists validatedAt on storeLicense and stays unlocked within 7 days', () => {
      storeLicense(KEY, INSTANCE, undefined, T0);

      expect(getStoredLicense()).toEqual({
        v: 1,
        key: KEY,
        instanceId: INSTANCE,
        validatedAt: T0,
      });
      expect(isOfflineGraceExpired(T0 + OFFLINE_GRACE_MS)).toBe(false);
      expect(isExportUnlocked(T0 + OFFLINE_GRACE_MS)).toBe(true);
    });

    it('locks Pro after the 7-day offline grace expires without clearing the stored key', () => {
      storeLicense(KEY, INSTANCE, undefined, T0);

      const pastGrace = T0 + OFFLINE_GRACE_MS + 1;
      expect(isOfflineGraceExpired(pastGrace)).toBe(true);
      expect(isExportUnlocked(pastGrace)).toBe(false);
      // Key remains stored so a later validate refreshes it without spending a new activation.
      expect(getStoredLicense()?.key).toBe(KEY);
    });

    it('requires daily re-validation once 24h have elapsed, and refreshes on success', () => {
      storeLicense(KEY, INSTANCE, undefined, T0);

      expect(needsDailyValidation(T0 + VALIDATION_INTERVAL_MS - 1)).toBe(false);
      expect(needsDailyValidation(T0 + VALIDATION_INTERVAL_MS)).toBe(true);

      recordValidationSuccess(T0 + VALIDATION_INTERVAL_MS);
      expect(needsDailyValidation(T0 + VALIDATION_INTERVAL_MS + 1000)).toBe(false);
    });

    it('treats legacy records without validatedAt as needing validation, not expired', () => {
      localStorage.setItem(
        'su-pro-export',
        JSON.stringify({ v: 1, key: KEY, instanceId: INSTANCE })
      );
      resetUnlockCache();

      expect(isOfflineGraceExpired(T0)).toBe(false);
      expect(isExportUnlocked(T0)).toBe(true);
      expect(needsDailyValidation(T0)).toBe(true);
    });
  });

  describe('applyProNow (v1.8 · 08 Pro без рекламы)', () => {
    afterEach(() => {
      document.documentElement.classList.remove('su-pro');
      delete window.__suPro;
      document.body.innerHTML = '';
    });

    it('marks the page Pro the way the <head> flag does', () => {
      applyProNow();

      expect(document.documentElement.classList.contains('su-pro')).toBe(true);
      expect(window.__suPro).toBe(true);
    });

    // Our slots' <ins> belongs to React: removing it by hand makes the slot's unmount throw.
    // Auto ads (anchor, vignette) are Google's own nodes and nothing else will take them down.
    it("removes Google's Auto ads but leaves the ins of our own slots to CSS", () => {
      document.body.innerHTML =
        '<div data-ad-name="results"><ins class="adsbygoogle" id="ours"></ins></div>' +
        '<ins class="adsbygoogle" id="auto" data-anchor-status="displayed"></ins>';

      applyProNow();

      expect(document.getElementById('auto')).toBeNull();
      expect(document.getElementById('ours')).not.toBeNull();
    });

    // adsbygoogle.js stays loaded for the rest of the SPA session, and Auto ads keep placing
    // units on later routes: one sweep at activation is not enough for someone who just paid.
    it('keeps removing Auto ads that Google places after the activation', async () => {
      document.body.innerHTML =
        '<div data-ad-name="results"><ins class="adsbygoogle" id="ours"></ins></div>';
      applyProNow();

      const late = document.createElement('div');
      late.className = 'google-auto-placed';
      late.innerHTML = '<ins class="adsbygoogle" id="late"></ins>';
      document.body.appendChild(late);
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(document.getElementById('late')).toBeNull();
      expect(document.getElementById('ours')).not.toBeNull();
    });
  });

  describe('pro plan and lapse (v1.8 · 03 ключ Pro)', () => {
    const T0 = 1_700_000_000_000;

    afterEach(() => {
      vi.useRealTimers();
    });

    it('stores the plan and reports it while Pro is active', () => {
      storeLicense(KEY, INSTANCE, 'month', T0);

      expect(getStoredLicense()).toMatchObject({ plan: 'month', validatedAt: T0 });
      expect(isProActive(T0 + 1)).toBe(true);
      vi.useFakeTimers({ now: T0 + 1 });
      expect(getProPlan()).toBe('month');
    });

    // Every buyer before v1.8 holds exactly this record.
    it('treats a pre-v1.8 record as active lifetime Pro', () => {
      localStorage.setItem(
        'su-pro-export',
        JSON.stringify({ v: 1, key: KEY, instanceId: INSTANCE })
      );
      resetUnlockCache();

      expect(isProActive()).toBe(true);
      expect(getProPlan()).toBe('lifetime');
    });

    it('reads an unknown stored plan as absent', () => {
      localStorage.setItem(
        'su-pro-export',
        JSON.stringify({ v: 1, key: KEY, instanceId: INSTANCE, validatedAt: T0, plan: T0 })
      );
      resetUnlockCache();

      expect(getStoredLicense()).not.toHaveProperty('plan');
      vi.useFakeTimers({ now: T0 });
      expect(getProPlan()).toBe('lifetime');
    });

    it('ends Pro, and the plan with it, once the offline grace has run out', () => {
      storeLicense(KEY, INSTANCE, 'year', T0);

      // The boundary is inclusive, as isOfflineGraceExpired has it; task 08's
      // <head> check must match this exactly.
      expect(isProActive(T0 + OFFLINE_GRACE_MS)).toBe(true);
      expect(isProActive(T0 + OFFLINE_GRACE_MS + 1)).toBe(false);
      vi.useFakeTimers({ now: T0 + OFFLINE_GRACE_MS + 1 });
      expect(getProPlan()).toBeNull();
    });

    it('keeps isExportUnlocked as the same rule', () => {
      storeLicense(KEY, INSTANCE, 'month', T0);

      expect(isExportUnlocked(T0 + OFFLINE_GRACE_MS + 1)).toBe(
        isProActive(T0 + OFFLINE_GRACE_MS + 1)
      );
    });

    it('keeps the plan through a daily validation refresh', () => {
      storeLicense(KEY, INSTANCE, 'month', T0);

      recordValidationSuccess(T0 + VALIDATION_INTERVAL_MS);

      expect(getStoredLicense()).toMatchObject({
        plan: 'month',
        validatedAt: T0 + VALIDATION_INTERVAL_MS,
      });
    });

    it('does not write a plan key for a legacy record it refreshes', () => {
      localStorage.setItem(
        'su-pro-export',
        JSON.stringify({ v: 1, key: KEY, instanceId: INSTANCE })
      );
      resetUnlockCache();

      recordValidationSuccess(T0);

      expect(JSON.parse(localStorage.getItem('su-pro-export') ?? '{}')).not.toHaveProperty('plan');
    });

    it('marks Pro as lapsed when the license is cleared', () => {
      storeLicense(KEY, INSTANCE, 'month', T0);

      clearLicense();

      expect(isProLapsed()).toBe(true);
    });

    it('is not lapsed for someone who never held a license', () => {
      expect(isProLapsed()).toBe(false);
    });

    it('forgets the lapse once dismissed, and notifies', () => {
      clearLicense();
      const listener = vi.fn();
      const unsubscribe = subscribeUnlock(listener);

      dismissProLapsed();
      unsubscribe();

      expect(isProLapsed()).toBe(false);
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('clears the lapse when a new license is stored', () => {
      clearLicense();

      storeLicense(KEY, INSTANCE, 'year', T0);

      expect(isProLapsed()).toBe(false);
    });
  });

  describe('getCustomerPortalUrl (v1.8 task 03)', () => {
    it('returns null when VITE_DODO_BUSINESS_ID is unset', () => {
      vi.stubEnv('VITE_DODO_BUSINESS_ID', '');
      expect(getCustomerPortalUrl()).toBeNull();
    });

    it('returns live portal URL for live checkout mode', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', 'https://checkout.dodopayments.com/buy/pdt_123');
      vi.stubEnv('VITE_DODO_BUSINESS_ID', 'bus_abc');
      expect(getCustomerPortalUrl()).toBe('https://customer.dodopayments.com/login/bus_abc');
    });

    it('returns test portal URL for test checkout mode', () => {
      vi.stubEnv('VITE_DODO_CHECKOUT_URL', 'https://test.checkout.dodopayments.com/buy/pdt_123');
      vi.stubEnv('VITE_DODO_BUSINESS_ID', 'bus_abc');
      expect(getCustomerPortalUrl()).toBe('https://test.customer.dodopayments.com/login/bus_abc');
    });
  });
});
