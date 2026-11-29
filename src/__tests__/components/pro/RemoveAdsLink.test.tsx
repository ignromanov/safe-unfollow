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
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('opens the Pro sheet from the ads', () => {
    render(<RemoveAdsLink />);

    fireEvent.click(screen.getByRole('button', { name: commonEN.pro.removeAds }));

    expect(vi.mocked(openProSheet)).toHaveBeenCalledWith('ads');
  });

  // CSS hides it before hydration (html.su-pro [data-pro-hide]); this is the
  // other half, after hydration.
  it('carries the pre-hydration hide marker', () => {
    render(<RemoveAdsLink />);

    expect(screen.getByRole('button', { name: commonEN.pro.removeAds })).toHaveAttribute(
      'data-pro-hide'
    );
  });

  it('is not rendered when ads are not configured', () => {
    vi.stubEnv('VITE_ADSENSE_CLIENT', '');
    render(<RemoveAdsLink />);

    expect(screen.queryByRole('button', { name: commonEN.pro.removeAds })).toBeNull();
  });
});
