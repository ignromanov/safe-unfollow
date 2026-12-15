import type { ProSheetSource } from '@/lib/export/pro-plans';

/**
 * Which surface a checkout was started from, kept across the full-page redirect to the
 * payment page and back. One sessionStorage item holding the source name alone (no key,
 * no count, nothing derived from the export), written when checkout starts and consumed
 * by the activation dialog the return opens. The tab survives the round trip; another
 * tab or another day is a different visit.
 */
const STORE_KEY = 'su-pro-checkout-source';

const SOURCES: readonly ProSheetSource[] = ['header', 'export', 'ads', 'expired', 'quota'];

export function rememberCheckoutSource(source: ProSheetSource): void {
  try {
    sessionStorage.setItem(STORE_KEY, source);
  } catch {
    // Storage refused: the return dialog just offers no handoff to the export.
  }
}

/** The source the purchase started from, removed on read; null when unknown. */
export function takeCheckoutSource(): ProSheetSource | null {
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    sessionStorage.removeItem(STORE_KEY);
    return SOURCES.find(source => source === raw) ?? null;
  } catch {
    return null;
  }
}
