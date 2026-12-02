import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import commonEN from '@/locales/en/common.json';

vi.mock('@/lib/pro/pro-sheet-opener', () => ({ openProSheet: vi.fn() }));

import { RemoveAdsLink } from '@/components/pro/RemoveAdsLink';
import { resetUnlockCache } from '@/lib/export/unlock';
import { openProSheet } from '@/lib/pro/pro-sheet-opener';

describe('RemoveAdsLink', () => {
  beforeEach(() => {
    localStorage.clear();
    resetUnlockCache();
    vi.clearAllMocks();
    vi.stubEnv('VITE_ADSENSE_CLIENT', 'ca-pub-test');
    vi.stubEnv('VITE_DODO_CHECKOUT_URL', 'https://checkout.dodopayments.com/buy/pdt_x');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('opens the Pro sheet from the ads', () => {
    render(<RemoveAdsLink slot="111" />);

    fireEvent.click(screen.getByRole('button', { name: commonEN.pro.removeAds }));

    expect(vi.mocked(openProSheet)).toHaveBeenCalledWith('ads');
  });

  // CSS hides it before hydration (html.su-pro [data-pro-hide]); this is the
  // other half, after hydration.
  it('carries the pre-hydration hide marker', () => {
    render(<RemoveAdsLink slot="111" />);

    expect(screen.getByRole('button', { name: commonEN.pro.removeAds })).toHaveAttribute(
      'data-pro-hide'
    );
  });

  it('is not rendered when ads are not configured', () => {
    vi.stubEnv('VITE_ADSENSE_CLIENT', '');
    render(<RemoveAdsLink slot="111" />);

    expect(screen.queryByRole('button', { name: commonEN.pro.removeAds })).toBeNull();
  });

  // A sheet that can only fail is worse than no link.
  it('is not rendered when checkout is not configured', () => {
    vi.stubEnv('VITE_DODO_CHECKOUT_URL', '');
    render(<RemoveAdsLink slot="111" />);

    expect(screen.queryByRole('button', { name: commonEN.pro.removeAds })).toBeNull();
  });

  it('is not rendered under a slot that is not configured', () => {
    render(<RemoveAdsLink slot={undefined} />);

    expect(screen.queryByRole('button', { name: commonEN.pro.removeAds })).toBeNull();
  });

  // AdSense polices accidental clicks: keep an explicit gap from the creative
  // above plus a 44px touch target (4px margin + ~14px inner top pad = 18px to
  // the label, 48px total matching UploadAdSlot's reserved height).
  it('keeps clearance from the unit above it with a 44px touch target', () => {
    render(<RemoveAdsLink slot="111" />);

    const className = screen.getByRole('button', { name: commonEN.pro.removeAds }).className;
    expect(className).toContain('mt-1');
    expect(className).toContain('min-h-11');
  });
});
