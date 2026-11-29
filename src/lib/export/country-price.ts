/**
 * Which country the buyer is checking out from — a prefill for the checkout's
 * country field and nothing else.
 *
 * There is no local price any more (v1.8 · 07 · цены (код)): one dollar price
 * everywhere, and Dodo's Adaptive Currency picks the buyer's currency from the
 * billing country. The `country=` prefill is what it reads first, so a reader
 * in Jakarta lands on a rupiah total without typing anything.
 *
 * The signal is the browser's own timezone. That is the only country signal
 * compatible with the privacy promise: an IP lookup is a request, and this page
 * makes none. Locale is not country and must not be used as one — Indian and
 * Philippine readers are served the English bundle.
 */

export type CheckoutCountry = 'ID' | 'IN' | 'PH';

/**
 * Every IANA zone we prefill a country for — the three markets that used to
 * carry a local price, where a wrong default currency costs the most.
 *
 * Indonesia spans four zones and all four are listed: a reader in Makassar is
 * as Indonesian as one in Jakarta, and only Jakarta is the obvious name.
 * `Asia/Calcutta` is the deprecated alias for `Asia/Kolkata` and is still what
 * some browsers report, so the map carries both rather than trusting that
 * every engine has migrated.
 */
const COUNTRY_BY_TIMEZONE: Record<string, CheckoutCountry> = {
  'Asia/Jakarta': 'ID',
  'Asia/Pontianak': 'ID',
  'Asia/Makassar': 'ID',
  'Asia/Jayapura': 'ID',
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'Asia/Manila': 'PH',
};

/**
 * The buyer's country when it is one we prefill, otherwise null.
 *
 * Never throws. `Intl` is present in every browser this product supports, but
 * a resolver that can throw would take the paywall down with it for a saving
 * of nothing — and null is a complete answer, not a degraded one: the
 * processor then detects the country itself.
 */
export function resolveCheckoutCountry(): CheckoutCountry | null {
  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return COUNTRY_BY_TIMEZONE[timeZone] ?? null;
  } catch {
    return null;
  }
}
