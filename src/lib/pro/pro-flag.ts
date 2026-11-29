/**
 * Whether this page is Pro, so no AdSense, GA4 or Funding Choices may load.
 *
 * Reads only the flag that the `#su-pro-flag` script in `<head>` sets on load and
 * `applyProNow()` sets after an activation. Entry-chunk modules (`ads/loader.ts`,
 * `ga4-loader.ts`, `AdSlot`) call this instead of `isProActive()`, which would pull
 * `unlock.ts` into the entry budget and give the page a second, later answer.
 */
export function hasProFlag(): boolean {
  return typeof window !== 'undefined' && window.__suPro === true;
}
