import { renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAutoAds } from '@/hooks/useAutoAds';

const CLIENT = 'ca-pub-5976295812261948';

const scripts = () => document.querySelectorAll('#adsbygoogle-js');

const renderAutoAds = (ready: boolean) =>
  renderHook(({ ready }) => useAutoAds(ready), {
    initialProps: { ready },
    wrapper: StrictMode,
  });

describe('useAutoAds', () => {
  beforeEach(() => {
    document.getElementById('adsbygoogle-js')?.remove();
    delete (window as { adsbygoogle?: unknown[] }).adsbygoogle;
    delete window.__suPro;
    window.history.pushState({}, '', '/results');
    vi.stubEnv('VITE_ADSENSE_CLIENT', CLIENT);
    vi.stubEnv('VITE_AD_PLACEHOLDERS', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    window.history.pushState({}, '', '/');
  });

  it('waits for the list', () => {
    const { rerender } = renderAutoAds(false);
    expect(scripts()).toHaveLength(0);

    rerender({ ready: true });

    expect(scripts()).toHaveLength(1);
    expect(window.adsbygoogle).toBeUndefined();
  });

  it('loads once and leaves the script in place on unmount', () => {
    const { rerender, unmount } = renderAutoAds(true);

    rerender({ ready: false });
    rerender({ ready: true });
    unmount();

    expect(scripts()).toHaveLength(1);
  });

  it('loads nothing when Pro is activated before the list is ready', () => {
    const { rerender } = renderAutoAds(false);
    window.__suPro = true;

    rerender({ ready: true });

    expect(scripts()).toHaveLength(0);
  });

  it('stays out without a configured client', () => {
    vi.stubEnv('VITE_ADSENSE_CLIENT', '');

    renderAutoAds(true);

    expect(scripts()).toHaveLength(0);
  });
});
