/**
 * Pro Export unlock state.
 *
 * The unlock is a Dodo Payments license: the key plus the instance id returned
 * by activation. Both live in localStorage because there is no server to hold
 * them. A forged entry is still possible, but it can no longer be handed to
 * someone else as a URL, and a leaked key can be disabled in the dashboard —
 * which the per-session validate call then acts on.
 */

import { resolveCheckoutCountry } from './country-price';
import { getApiBase } from './license';
import { isProPlan, passProductId, type PassPlan, type ProPlan } from './pro-plans';
import { setProChecking } from '@/lib/pro/pro-motion';

const UNLOCK_STORAGE_KEY = 'su-pro-export';
/** Set when `validate` ended a license, so the UI can say Pro is no longer active (task 06). */
const LAPSED_STORAGE_KEY = 'su-pro-lapsed';
const LICENSE_QUERY_PARAM = 'license_key';

/**
 * Everything else Dodo appends to the return URL. None of it is ours to keep:
 * `email` identifies the buyer, and `payment_id` links this browser to a
 * purchase record. Both are stripped in the same pass as the key so they never
 * reach history, the referrer, or the Umami pageview.
 */
const CHECKOUT_QUERY_PARAMS = ['payment_id', 'subscription_id', 'status', 'email'] as const;

export interface StoredLicense {
  v: 1;
  key: string;
  instanceId: string;
  /** Epoch ms of the last successful activate or validate call (v1.8 task 03). */
  validatedAt?: number;
  /** Which product the key was bought as. Absent = `lifetime`. A label only: `validate` grants Pro. */
  plan?: ProPlan;
}

/** Re-validate a stored license at most once every 24 hours. */
export const VALIDATION_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** Offline grace window before an unvalidated stored license pauses Pro access. */
export const OFFLINE_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

const listeners = new Set<() => void>();
let licenseCache: StoredLicense | null | undefined;
let isStorageListenerAttached = false;
let hasValidatedThisSession = false;

function notifyUnlockChanged(): void {
  for (const listener of listeners) {
    listener();
  }
}

/** Drops the memoized license so the next read hits localStorage again. */
export function resetUnlockCache(): void {
  licenseCache = undefined;
}

/** Test seam: the per-session validation flag is module state by design. */
export function resetValidationFlag(): void {
  hasValidatedThisSession = false;
}

function handleStorageEvent(event: StorageEvent): void {
  // key === null means the whole storage was cleared
  if (event.key !== null && event.key !== UNLOCK_STORAGE_KEY) return;
  resetUnlockCache();
  notifyUnlockChanged();
}

/**
 * Subscribes to unlock-state changes, including purchases completed in another
 * tab. A single shared `storage` listener serves all subscribers.
 */
export function subscribeUnlock(listener: () => void): () => void {
  listeners.add(listener);

  if (!isStorageListenerAttached && typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorageEvent);
    isStorageListenerAttached = true;
  }

  return () => {
    listeners.delete(listener);
  };
}

/**
 * Whether Pro Export is configured *usably*. When false, no export UI renders.
 *
 * A checkout URL alone is not enough: the License API host is read off that
 * same URL, so a value we cannot map to a mode (a dodo.pe short link, a custom
 * domain) would let us take money and then reject the resulting key against the
 * wrong host. Not selling is the only safe answer to "which mode is this?".
 */
export function isExportFeatureEnabled(): boolean {
  return getApiBase() !== null;
}

/**
 * Where the split between the two populations the paywall data is read at
 * falls. Not a device class — a viewport width, which is all the buyer's
 * browser can honestly tell us and all the funnel is ever split by.
 */
const DESKTOP_MIN_WIDTH_PX = 768;

/**
 * The checkout URL for one pass, with the return address and the buyer's
 * context attached, or null if checkout or that pass's product is not
 * configured.
 *
 * `redirect_url` is built from the live location rather than baked into the
 * configured value, for two reasons found the hard way. Without the parameter,
 * Dodo keeps the buyer on its own status page and the license key never reaches
 * us — observed on a real test purchase. And a value baked in from the
 * dashboard points at production, so no preview deploy and no localhost could
 * ever complete a purchase loop; testing the paid path would require shipping
 * it first.
 *
 * The current pathname is the page the buyer is on, in their own language, so
 * this returns them to /ru/results (or /ru/ from the header) rather than
 * bouncing them through the language redirect with their key in tow.
 *
 * `country` is a prefill and never `disableCountry`: an Indonesian speaker in
 * the Netherlands has to be able to correct it. There is no local price any
 * more; the prefill is what Dodo's Adaptive Currency reads to pick the
 * buyer's currency. It is omitted rather than sent empty when the
 * timezone resolves to none of the prefilled markets, because an absent parameter is what
 * lets the processor fall back to its own detection.
 *
 * The two `metadata_*` values are the join our own funnel has never had.
 * Every settled and failed payment on the processor's side has so far been
 * unattributable to the paywall view that produced it, which is why "mobile:
 * 303 views, 0 sales" has stayed a fact with no cause attached.
 *
 * The row count is deliberately not among them, and re-adding it needs a new
 * ruling rather than a rebuild of this comment. It is derived from the reader's
 * Instagram export — the size of their follower graph — and it would land on a
 * record that already carries their email address and card country, where an
 * exact following count is public on the profile it belongs to and close enough
 * to an identifier to match a paying customer to a named account. A bucket is
 * no answer: it is still derived from the export. The device class is what
 * answers "mobile converts at zero"; row size joins on our own side instead,
 * via `row_count` on `paywall_view` plus device, locale, country and time.
 * Ruled 2026-09-03 (velum-cdpo), GH#176.
 */
export function buildCheckoutUrl(locale: string, plan: PassPlan): string | null {
  const configured = getCheckoutUrl();
  const productId = passProductId(plan);
  if (configured === null || productId === null || typeof window === 'undefined') return null;

  try {
    // Only the host survives from the configured link: it decides test or live
    // mode. Its path is the pre-v1.8 product and its query a dashboard default,
    // so neither may ride along on a pass checkout.
    const url = new URL(`/buy/${encodeURIComponent(productId)}`, new URL(configured).origin);
    url.searchParams.set('redirect_url', window.location.origin + window.location.pathname);

    const country = resolveCheckoutCountry();
    if (country !== null) url.searchParams.set('country', country);

    // We run no discount codes, so the field is pure friction on the one form
    // where 69% of arrivals leave before choosing a payment method at all.
    url.searchParams.set('showDiscounts', 'false');

    // Single Page Checkout puts wallets (Apple/Google Pay) at top with minimal address fields.
    url.searchParams.set('singlePage', 'true');

    url.searchParams.set(
      'metadata_device',
      window.innerWidth >= DESKTOP_MIN_WIDTH_PX ? 'desktop' : 'mobile'
    );
    url.searchParams.set('metadata_locale', locale);
    url.searchParams.set('metadata_plan', plan);

    return url.toString();
  } catch {
    return null;
  }
}

/** The Dodo Payments hosted checkout URL as configured, or null if unset. */
export function getCheckoutUrl(): string | null {
  const url = import.meta.env.VITE_DODO_CHECKOUT_URL;
  return url ? url : null;
}

/**
 * Dodo Customer Portal login URL for self-service key recovery, or null when
 * `VITE_DODO_BUSINESS_ID` is not configured. Host matches the active checkout mode.
 */
export function getCustomerPortalUrl(): string | null {
  const businessId = import.meta.env.VITE_DODO_BUSINESS_ID?.trim();
  if (!businessId) return null;
  const apiBase = getApiBase();
  const host =
    apiBase === 'https://test.dodopayments.com'
      ? 'https://test.customer.dodopayments.com'
      : 'https://customer.dodopayments.com';
  return `${host}/login/${encodeURIComponent(businessId)}`;
}

function readStoredLicense(): StoredLicense | null {
  if (typeof window === 'undefined') return null;

  const raw = localStorage.getItem(UNLOCK_STORAGE_KEY);
  if (raw === null) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    // The `object` check below is what actually rejects the pre-license '1'
    // flag (JSON.parse('1') succeeds and returns the number 1) — the flag
    // was never a valid license shape, so it falls through to null.
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'key' in parsed &&
      'instanceId' in parsed &&
      typeof (parsed as StoredLicense).key === 'string' &&
      typeof (parsed as StoredLicense).instanceId === 'string'
    ) {
      const { key, instanceId, validatedAt, plan } = parsed as StoredLicense;
      const license: StoredLicense = { v: 1, key, instanceId };
      if (typeof validatedAt === 'number' && Number.isFinite(validatedAt)) {
        license.validatedAt = validatedAt;
      }
      if (isProPlan(plan)) license.plan = plan;
      return license;
    }
  } catch {
    // Anything that isn't even valid JSON is not a license.
  }

  return null;
}

/** The stored license, memoized: this is read on every render via useSyncExternalStore. */
export function getStoredLicense(): StoredLicense | null {
  if (licenseCache === undefined) {
    licenseCache = readStoredLicense();
  }
  return licenseCache;
}

/**
 * True when a stored license has gone past the 7-day offline grace window
 * without a successful validation. Legacy records without `validatedAt` are
 * not treated as expired until their first validation attempt.
 */
export function isOfflineGraceExpired(now: number = Date.now()): boolean {
  const license = getStoredLicense();
  if (!license || license.validatedAt === undefined) return false;
  return now - license.validatedAt > OFFLINE_GRACE_MS;
}

/**
 * The one entitlement rule: a stored license, and either no `validatedAt` (a
 * pre-v1.8 record, Pro until its first check) or one within the offline grace.
 * Task 08's `<head>` check repeats it, inclusive boundary included.
 */
export function isProActive(now: number = Date.now()): boolean {
  return getStoredLicense() !== null && !isOfflineGraceExpired(now);
}

/** The pre-v1.8 name of `isProActive`, kept for its existing callers. */
export const isExportUnlocked = isProActive;

/**
 * Makes the current page Pro right after an activation, as the `#su-pro-flag` script in
 * `index.html` does on load: `html.su-pro` (CSS hides our ad containers) and
 * `window.__suPro` (no new AdSense or GA4 load). Google's Auto ads are removed outright; the
 * `<ins>` inside our own `[data-ad-name]` slots is left to CSS, because React owns it and
 * would throw on unmount if it were gone. `adsbygoogle.js` itself stays loaded until the next
 * full page load, so Auto ads it places later in this SPA session are removed as they appear.
 */
export function applyProNow(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.add('su-pro');
  window.__suPro = true;
  removeAutoAds();
  if (!autoAdsObserver && typeof MutationObserver !== 'undefined') {
    autoAdsObserver = new MutationObserver(removeAutoAds);
    autoAdsObserver.observe(document.body, { childList: true, subtree: true });
  }
}

let autoAdsObserver: MutationObserver | null = null;

/** Removes Google's Auto ads: every `ins.adsbygoogle` outside our own `[data-ad-name]` slots. */
function removeAutoAds(): void {
  document.querySelectorAll('ins.adsbygoogle').forEach(node => {
    if (!node.closest('[data-ad-name]')) node.remove();
  });
}

/** The active license's plan, or null when Pro is not active. */
export function getProPlan(): ProPlan | null {
  if (!isProActive()) return null;
  return getStoredLicense()?.plan ?? 'lifetime';
}

/** True after `validate` ended a license on this browser, until dismissed or a new one is stored. */
export function isProLapsed(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(LAPSED_STORAGE_KEY) !== null;
}

export function dismissProLapsed(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(LAPSED_STORAGE_KEY);
  notifyUnlockChanged();
}

/**
 * Persists an activated license (key, instanceId, validatedAt and plan — never PII) and notifies
 * subscribers. An undefined plan writes no `plan` key, so a pre-v1.8 record keeps its shape.
 */
export function storeLicense(
  key: string,
  instanceId: string,
  plan: ProPlan | undefined,
  now: number = Date.now()
): void {
  if (typeof window === 'undefined') return;

  const license: StoredLicense = { v: 1, key, instanceId, validatedAt: now };
  if (plan !== undefined) license.plan = plan;
  localStorage.setItem(UNLOCK_STORAGE_KEY, JSON.stringify(license));
  // A new purchase after a pass ended must not keep showing the end of the old one.
  localStorage.removeItem(LAPSED_STORAGE_KEY);
  licenseCache = license;
  notifyUnlockChanged();
}

/**
 * Whether `checked` is still the stored license. A validate verdict arrives up to
 * 4s after it was asked for, and a checkout return can store a new key meanwhile
 * (Layout runs both on the same page load): a late `valid:false` for the old key
 * must not delete the one just bought.
 */
export function isStillStoredLicense(checked: StoredLicense): boolean {
  const current = getStoredLicense();
  return current?.key === checked.key && current.instanceId === checked.instanceId;
}

/** Refreshes `validatedAt` after a successful `POST /licenses/validate` check. */
export function recordValidationSuccess(now: number = Date.now()): void {
  const existing = getStoredLicense();
  if (!existing) return;
  storeLicense(existing.key, existing.instanceId, existing.plan, now);
}

/**
 * Removes the license — used only when validation returns an explicit negative,
 * which is why it also records the lapse.
 */
export function clearLicense(): void {
  if (typeof window === 'undefined') return;

  localStorage.removeItem(UNLOCK_STORAGE_KEY);
  localStorage.setItem(LAPSED_STORAGE_KEY, '1');
  licenseCache = null;
  notifyUnlockChanged();
}

/**
 * The key `stripCheckoutReturnParams` took out of the URL, waiting for
 * `consumeLicenseParam`. In memory: it dies with the page, like the URL it
 * came from would have.
 */
let heldLicenseKey: string | null = null;

/**
 * The one copy of that key a reload can see (v1.8 · 06, F4). The URL is clean by
 * then, so a stale-chunk reload before activation settled used to lose the
 * purchase until the receipt email. Ruled by velum-cdpo 2026-11-30: one
 * sessionStorage item holding the key alone, written only by
 * `stripCheckoutReturnParams`, read only by `consumeLicenseParam`, and removed
 * by `clearPendingLicenseKey` when activation settles, whatever the outcome.
 */
const PENDING_KEY_STORAGE_KEY = 'su-pro-pending-key';
/** Read once per page, so a remounted Layout cannot start a second activation. */
let hasReadPendingKey = false;

function readPendingLicenseKey(): string | null {
  try {
    return sessionStorage.getItem(PENDING_KEY_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Ends the reload-surviving copy of a checkout key: activation settled, or none is needed. */
export function clearPendingLicenseKey(): void {
  try {
    sessionStorage.removeItem(PENDING_KEY_STORAGE_KEY);
  } catch {
    // Storage refused: nothing was written either.
  }
}

/**
 * Strips the whole checkout return payload from the current URL, leaving
 * unrelated params (UTM tags and the like) intact, and holds the key for
 * `consumeLicenseParam`. Activates nothing and stores nothing.
 *
 * `main.tsx` calls this before the router is created and before any
 * third-party script is injected — the only point early enough. Umami's
 * tracker is inserted from JS, so it is async whatever its `defer` says, and
 * a cached copy can read `location.href` before React commits anything (GH#312).
 */
export function stripCheckoutReturnParams(): void {
  if (typeof window === 'undefined') return;

  const url = new URL(window.location.href);
  const rawKey = url.searchParams.get(LICENSE_QUERY_PARAM);

  const strippedAny = [LICENSE_QUERY_PARAM, ...CHECKOUT_QUERY_PARAMS].reduce((stripped, param) => {
    if (!url.searchParams.has(param)) return stripped;
    url.searchParams.delete(param);
    return true;
  }, false);

  // Rewriting an untouched URL would push a needless history entry on every
  // ordinary page load.
  if (strippedAny) {
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  }

  if (rawKey !== null) heldLicenseKey = rawKey;
  // The header chip loops from first paint while a returning buyer's key is
  // confirmed (v1.8 · 06): hydration and the key dialog's chunk come first, and
  // nothing else on screen says the payment is being taken in. Layout clears it
  // when it opens no dialog; LicenseDialog clears it when activation settles.
  if (rawKey?.trim() && isExportFeatureEnabled()) {
    setProChecking(true);
    try {
      sessionStorage.setItem(PENDING_KEY_STORAGE_KEY, rawKey);
    } catch {
      // Storage refused: the key still reaches Layout from memory on this page.
    }
  }
}

/**
 * Takes the licence key the checkout return carried, once per page. The
 * bootstrap has normally stripped the URL already and this reads the held key,
 * or after a reload the pending copy, which it leaves for the settle; it strips
 * again itself so a caller that runs without the bootstrap still leaves
 * nothing in the address bar.
 *
 * Returns the raw key; activation is the caller's job.
 */
export function consumeLicenseParam(): string | null {
  stripCheckoutReturnParams();

  const rawKey = heldLicenseKey ?? (hasReadPendingKey ? null : readPendingLicenseKey());
  heldLicenseKey = null;
  hasReadPendingKey = true;

  if (rawKey === null) return null;

  // Dodo comma-joins keys when one purchase grants several. We grant one, so
  // anything past the first comma is a misconfiguration — better to activate
  // the first key than to send the whole string and get an unexplainable 404.
  return rawKey.split(',')[0] ?? rawKey;
}

/** True until the first validation of this browser session. */
export function shouldValidateThisSession(): boolean {
  return !hasValidatedThisSession;
}

/**
 * True when a stored license should be re-validated now: once per 24h (or
 * immediately for a legacy record lacking `validatedAt`), at most once per session.
 */
export function needsDailyValidation(now: number = Date.now()): boolean {
  if (hasValidatedThisSession) return false;
  const license = getStoredLicense();
  if (!license) return false;
  if (license.validatedAt === undefined) return true;
  return now - license.validatedAt >= VALIDATION_INTERVAL_MS;
}

export function markValidatedThisSession(): void {
  hasValidatedThisSession = true;
}
