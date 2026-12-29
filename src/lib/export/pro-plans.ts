/**
 * Pro plans (v1.8). The plan is a label: it names which product a license was
 * bought as, for the header and for `pro_visit`. It never grants anything —
 * entitlement comes from Dodo's `validate`, so a misconfigured product id can
 * mislabel a pass as lifetime but cannot extend it past its end.
 */

export type PassPlan = 'month' | 'year';

/** `lifetime` is the pre-v1.8 one-time product, and anything we cannot name. */
export type ProPlan = PassPlan | 'lifetime';

/** Where the Pro sheet was opened from. Shared by tasks 07a, 09, 06, 11, and v1.9 quota. */
export const PRO_SHEET_SOURCES = [
  'header',
  'export',
  'ads',
  'expired',
  'quota',
  'sort',
  'lists',
] as const;
export type ProSheetSource = (typeof PRO_SHEET_SOURCES)[number];

/**
 * What each pass costs, in US dollars, everywhere. One price, no local grid:
 * Dodo's Adaptive Currency shows the buyer their own currency at checkout, so
 * the amount here is the list price and no exchange rate lives in this code.
 */
export const PASS_PRICE_USD: Readonly<Record<PassPlan, number>> = { month: 7.99, year: 19.99 };

/** The pass the Pro sheet preselects. */
export const DEFAULT_PASS: PassPlan = 'month';

/**
 * A pass price spelled the way the reader's language writes dollars: `$7.99`
 * in `en`, `7,99 $` in `ru`. `US$` where a bare `$` would read as another
 * dollar is Intl's choice and the right one, so no `currencyDisplay` override.
 */
export function formatPassPrice(plan: PassPlan, locale: string): string {
  const amount = PASS_PRICE_USD[plan];
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' }).format(amount);
  } catch {
    return new Intl.NumberFormat('en', { style: 'currency', currency: 'USD' }).format(amount);
  }
}

const PRO_PLANS: readonly ProPlan[] = ['month', 'year', 'lifetime'];

export function isProPlan(value: unknown): value is ProPlan {
  return typeof value === 'string' && (PRO_PLANS as readonly string[]).includes(value);
}

/**
 * The plan a product id stands for. Env is read per call, not at import, so a
 * build and a test see the same values.
 *
 * An empty id short-circuits before any comparison: on a build with the pass
 * variables unset, `undefined === undefined` would otherwise make every key a
 * month pass.
 */
export function resolvePlan(productId: string | undefined): ProPlan {
  if (!productId) return 'lifetime';
  if (productId === passProductId('month')) return 'month';
  if (productId === passProductId('year')) return 'year';
  return 'lifetime';
}

/**
 * The Dodo product a pass is sold as, trimmed, or null when unset. The one
 * reader of `VITE_DODO_PRODUCT_MONTH` / `_YEAR`: the checkout link opens this
 * id and `resolvePlan` names it on the way back, so a pasted value with a
 * stray newline cannot make the two disagree.
 */
export function passProductId(plan: PassPlan): string | null {
  const raw =
    plan === 'month'
      ? import.meta.env.VITE_DODO_PRODUCT_MONTH
      : import.meta.env.VITE_DODO_PRODUCT_YEAR;
  const id = raw?.trim();
  return id ? id : null;
}
