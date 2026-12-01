import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import commonEN from '@/locales/en/common.json';

vi.mock('@/lib/pro/pro-sheet-opener', () => ({ openProSheet: vi.fn() }));

import { ProLapsedBannerMount } from '@/components/pro/ProLapsedBannerMount';
import { clearLicense, resetUnlockCache, storeLicense } from '@/lib/export/unlock';
import { openProSheet } from '@/lib/pro/pro-sheet-opener';

const L = commonEN.pro.lapsed;

describe('ProLapsedBanner', () => {
  beforeEach(() => {
    localStorage.clear();
    resetUnlockCache();
    vi.clearAllMocks();
  });

  it('is not shown to a reader who never had Pro', () => {
    render(<ProLapsedBannerMount />);

    expect(screen.queryByText(L.text)).toBeNull();
  });

  it('appears once a license has ended, as a strip and not a dialog', async () => {
    storeLicense(
      '38b1460a-5104-4067-a91d-77b872934d51',
      'f90ec370-fd83-46a5-8bbd-44a241e78665',
      'month'
    );
    render(<ProLapsedBannerMount />);

    act(() => clearLicense());

    expect(await screen.findByText(L.text)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('renews through the Pro sheet and can be dismissed', async () => {
    storeLicense(
      '38b1460a-5104-4067-a91d-77b872934d51',
      'f90ec370-fd83-46a5-8bbd-44a241e78665',
      'month'
    );
    act(() => clearLicense());
    render(<ProLapsedBannerMount />);

    fireEvent.click(await screen.findByRole('button', { name: L.renew }));
    expect(vi.mocked(openProSheet)).toHaveBeenCalledWith('expired');

    fireEvent.click(screen.getByRole('button', { name: L.dismiss }));
    expect(screen.queryByText(L.text)).toBeNull();
  });

  it('gives Renew and Dismiss 44px touch targets', async () => {
    storeLicense(
      '38b1460a-5104-4067-a91d-77b872934d51',
      'f90ec370-fd83-46a5-8bbd-44a241e78665',
      'month'
    );
    act(() => clearLicense());
    render(<ProLapsedBannerMount />);

    expect((await screen.findByRole('button', { name: L.renew })).className).toContain('min-h-11');
    expect(screen.getByRole('button', { name: L.dismiss }).className).toContain('size-11');
  });
});
