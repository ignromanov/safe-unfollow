import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadAutoAds, pushAdSlot } from '@/lib/ads/loader';

const CLIENT = 'ca-pub-5976295812261948';

describe('ads/loader', () => {
  beforeEach(() => {
    delete (window as { adsbygoogle?: unknown[] }).adsbygoogle;
    document.getElementById('adsbygoogle-js')?.remove();
    delete window.__suPro;
  });

  it('initializes the adsbygoogle queue and pushes a fill request', () => {
    expect(() => pushAdSlot(CLIENT)).not.toThrow();
    expect(Array.isArray(window.adsbygoogle)).toBe(true);
    expect(window.adsbygoogle).toHaveLength(1);
  });

  it('appends to an existing adsbygoogle queue', () => {
    window.adsbygoogle = [{}];
    pushAdSlot(CLIENT);
    expect(window.adsbygoogle).toHaveLength(2);
  });

  it('injects nothing once the page is Pro, even for a slot mounted before activation', () => {
    window.__suPro = true;

    pushAdSlot(CLIENT);

    expect(document.getElementById('adsbygoogle-js')).toBeNull();
    expect(window.adsbygoogle).toBeUndefined();
  });

  it('injects the adsbygoogle script exactly once with the client id', () => {
    pushAdSlot(CLIENT);
    pushAdSlot(CLIENT);

    const scripts = document.querySelectorAll('#adsbygoogle-js');
    expect(scripts).toHaveLength(1);

    const script = scripts[0] as HTMLScriptElement;
    expect(script.src).toContain('adsbygoogle.js');
    expect(script.src).toContain(CLIENT);
  });

  describe('loadAutoAds', () => {
    beforeEach(() => {
      vi.stubEnv('VITE_AD_PLACEHOLDERS', '');
      window.history.pushState({}, '', '/results');
    });

    afterEach(() => {
      vi.unstubAllEnvs();
      window.history.pushState({}, '', '/');
    });

    const scripts = () => document.querySelectorAll<HTMLScriptElement>('#adsbygoogle-js');

    it('loads the script without asking for a unit', () => {
      loadAutoAds(CLIENT);

      expect(scripts()).toHaveLength(1);
      const url = new URL(scripts()[0]!.src);
      expect(url.pathname).toMatch(/adsbygoogle\.js$/);
      expect([...url.searchParams]).toEqual([['client', CLIENT]]);
      expect(window.adsbygoogle).toBeUndefined();
      expect(Object.keys(scripts()[0]!.dataset)).toEqual([]);
    });

    it('loads once after two calls', () => {
      loadAutoAds(CLIENT);
      loadAutoAds(CLIENT);

      expect(scripts()).toHaveLength(1);
    });

    it('loads once after a slot has already loaded it', () => {
      pushAdSlot(CLIENT);
      loadAutoAds(CLIENT);

      expect(scripts()).toHaveLength(1);
      expect(window.adsbygoogle).toHaveLength(1);
    });

    it('swallows a throwing appendChild', () => {
      const append = vi.spyOn(document.head, 'appendChild').mockImplementation(() => {
        throw new Error('blocked');
      });

      expect(() => loadAutoAds(CLIENT)).not.toThrow();
      expect(append).toHaveBeenCalledTimes(1);
      append.mockRestore();
    });

    it('stays out for Pro', () => {
      window.__suPro = true;

      loadAutoAds(CLIENT);

      expect(scripts()).toHaveLength(0);
    });

    it.each(['/sample', '/es/sample'])('stays out on %s', route => {
      window.history.pushState({}, '', route);

      loadAutoAds(CLIENT);

      expect(scripts()).toHaveLength(0);
    });

    it('stays out without a client', () => {
      loadAutoAds('');

      expect(scripts()).toHaveLength(0);
    });

    it('stays out on a build with ad placeholders', () => {
      vi.stubEnv('VITE_AD_PLACEHOLDERS', '1');

      loadAutoAds(CLIENT);

      expect(scripts()).toHaveLength(0);
    });
  });
});
