/**
 * Pro plans (v1.8). The plan is a label: it names which product a license was
 * bought as, for the header and for `pro_visit`. It never grants anything —
 * entitlement comes from Dodo's `validate`, so a misconfigured product id can
 * mislabel a pass as lifetime but cannot extend it past its end.
 */

export type PassPlan = 'month' | 'year';

/** `lifetime` is the pre-v1.8 one-time product, and anything we cannot name. */
export type ProPlan = PassPlan | 'lifetime';

/** Where the Pro sheet was opened from. Shared by tasks 07a, 09, 06 and 11. */
export type ProSheetSource = 'header' | 'export' | 'ads' | 'expired';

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
  if (productId === import.meta.env.VITE_DODO_PRODUCT_MONTH) return 'month';
  if (productId === import.meta.env.VITE_DODO_PRODUCT_YEAR) return 'year';
  return 'lifetime';
}
