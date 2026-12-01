/**
 * Turning Pro on in a page that loaded as free (v1.8 · 08 Pro без рекламы). Only the key
 * dialog and "Your Pro" use this, both lazy, so it lives outside `unlock.ts`, which the
 * entry chunk carries.
 */

import { disableGa4 } from '@/lib/ga4-loader';

/**
 * Makes the current page Pro right after an activation, as the `#su-pro-flag` script in
 * `index.html` does on load: `html.su-pro` (CSS hides our ad containers) and
 * `window.__suPro` (no new AdSense or GA4 load). Google's Auto ads are removed outright; the
 * `<ins>` inside our own `[data-ad-name]` slots is left to CSS, because React owns it and
 * would throw on unmount if it were gone. `adsbygoogle.js` itself stays loaded until the next
 * full page load, so Auto ads it places later in this SPA session are removed as they appear.
 * A GA4 that already loaded here is stopped by Google's `ga-disable-*` kill switch, the one the
 * tracking opt-out uses, so it sends no `page_view` on the SPA navigations that follow.
 */
export function applyProNow(): void {
  if (typeof document === 'undefined') return;
  proTurnedOnThisPage = true;
  document.documentElement.classList.add('su-pro');
  window.__suPro = true;
  disableGa4();
  removeAutoAds();
  if (!autoAdsObserver && typeof MutationObserver !== 'undefined') {
    autoAdsObserver = new MutationObserver(removeAutoAds);
    autoAdsObserver.observe(document.body, { childList: true, subtree: true });
  }
}

let autoAdsObserver: MutationObserver | null = null;

/**
 * Set by `applyProNow` and nothing else (velum-cdpo, v1.8 В5 §2): this page loaded its ad
 * scripts before Pro, so here they are hidden, not unloaded, until a reload. Not
 * `window.__suPro`, which the `<head>` script sets on every Pro load.
 */
let proTurnedOnThisPage = false;

export function wasProTurnedOnThisPage(): boolean {
  return proTurnedOnThisPage;
}

/** Removes Google's Auto ads: every `ins.adsbygoogle` outside our own `[data-ad-name]` slots. */
function removeAutoAds(): void {
  document.querySelectorAll('ins.adsbygoogle').forEach(node => {
    if (!node.closest('[data-ad-name]')) node.remove();
  });
}
