/**
 * AdSense runtime helper.
 *
 * The `adsbygoogle.js` script is injected lazily — when an eligible ad slot
 * approaches the viewport (see AdSlot), or without any slot of ours when a page
 * asks for Auto ads alone (see useAutoAds). Neither path loads it for a visitor
 * who lands on `/sample` directly; that is the only route-based exclusion.
 * Injection is idempotent by tag id and there is no teardown, so once either
 * has fired, the script survives client-side navigation to every route,
 * including `/sample`, which declares no slot of its own. Google's Auto ads
 * then serve there too; the privacy policy §5.4 is worded around this rather
 * than around the slots we declare. For EEA/UK/CH visitors the script still
 * loads, and Google's certified CMP gates ad serving on the user's consent
 * choice. Ownership verification for Google's site review uses the inert
 * `<meta name="google-adsense-account">` tag in index.html, which sets no
 * cookies and makes no network calls.
 */

import { hasProFlag } from '../pro/pro-flag';
import { isSampleRoute } from './eligibility';

/** Id of the injected script tag; used to keep injection idempotent. */
const AD_SCRIPT_ID = 'adsbygoogle-js';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/**
 * Inject `adsbygoogle.js` once. No-op if the tag is already present or when
 * running without a DOM.
 */
function ensureAdScript(client: string): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(AD_SCRIPT_ID)) return;

  const script = document.createElement('script');
  script.id = AD_SCRIPT_ID;
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
    client
  )}`;
  document.head.appendChild(script);
}

/**
 * Load the script for Google's Auto ads without asking for a unit of ours.
 * Takes the publisher id only: nothing about the page's content goes with it.
 */
export function loadAutoAds(client: string): void {
  if (typeof window === 'undefined' || !client) return;
  if (hasProFlag() || isSampleRoute()) return;
  // Preview builds never load adsbygoogle.js (vite/build-env.ts).
  if (import.meta.env.VITE_AD_PLACEHOLDERS === '1') return;
  try {
    ensureAdScript(client);
  } catch {
    // Swallow — ads must never break the app.
  }
}

/**
 * Inject the AdSense script (once) and request a fill for the most recently
 * mounted `<ins>` slot. Only called for eligible slots, so the script never
 * loads for geo-blocked visitors.
 *
 * Safe to call before the script finishes loading — the push queue is drained
 * once adsbygoogle.js is ready.
 */
export function pushAdSlot(client: string): void {
  if (typeof window === 'undefined') return;
  // A slot mounted before an activation can still approach the viewport after it.
  if (hasProFlag()) return;
  try {
    ensureAdScript(client);
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  } catch {
    // Swallow — ads must never break the app.
  }
}
