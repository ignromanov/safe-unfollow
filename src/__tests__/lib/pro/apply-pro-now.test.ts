import { afterEach, describe, expect, it } from 'vitest';

import { GA4_MEASUREMENT_ID } from '@/lib/ga4-loader';
import { applyProNow } from '@/lib/pro/apply-pro-now';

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

  // A GA4 that loaded before the activation would keep sending page_view on every SPA
  // navigation until a reload. Google's own kill switch stops it now, as the tracking
  // opt-out already does (velum-cdpo, recommended; operator, 2026-11-30).
  it('stops a GA4 that already loaded in this page', () => {
    const flag = `ga-disable-${GA4_MEASUREMENT_ID}`;
    delete (window as unknown as Record<string, unknown>)[flag];

    applyProNow();

    expect((window as unknown as Record<string, unknown>)[flag]).toBe(true);
    delete (window as unknown as Record<string, unknown>)[flag];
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
