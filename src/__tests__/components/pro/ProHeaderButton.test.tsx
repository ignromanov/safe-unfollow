import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import commonEN from '@/locales/en/common.json';

vi.mock('@/lib/stats', () => ({ analytics: { proHeaderClick: vi.fn() } }));
vi.mock('@/lib/pro/pro-sheet-opener', () => ({ openProSheet: vi.fn(), openProStatus: vi.fn() }));

import { ProHeaderButton, pageOf } from '@/components/pro/ProHeaderButton';
import { resetUnlockCache, storeLicense } from '@/lib/export/unlock';
import { openProSheet, openProStatus } from '@/lib/pro/pro-sheet-opener';
import { analytics } from '@/lib/stats';

const H = commonEN.pro.header;

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ProHeaderButton />
    </MemoryRouter>
  );
}

describe('ProHeaderButton', () => {
  beforeEach(() => {
    localStorage.clear();
    resetUnlockCache();
    vi.clearAllMocks();
    vi.stubEnv('VITE_DODO_CHECKOUT_URL', 'https://checkout.dodopayments.com/buy/pdt_x');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ['/', 'home'],
    ['/ru/', 'home'],
    ['/upload', 'upload'],
    ['/ru/upload', 'upload'],
    ['/results', 'results'],
    ['/sample', 'sample'],
    ['/privacy', 'privacy'],
    ['/terms', 'terms'],
    ['/docs-like/x', 'other'],
  ] as const)('names %s as %s', (path, page) => {
    expect(pageOf(path)).toBe(page);
  });

  it('opens the Pro sheet from the header for a reader without Pro', () => {
    renderAt('/ru/upload');

    fireEvent.click(screen.getByRole('button', { name: H.aria }));

    expect(vi.mocked(analytics.proHeaderClick)).toHaveBeenCalledWith('upload');
    expect(vi.mocked(openProSheet)).toHaveBeenCalledWith('header');
  });

  it('shows Pro ✓ and opens the status for a Pro owner, without a sale event', () => {
    storeLicense(
      '38b1460a-5104-4067-a91d-77b872934d51',
      'f90ec370-fd83-46a5-8bbd-44a241e78665',
      'year'
    );
    renderAt('/');

    const button = screen.getByRole('button', { name: H.ariaActive });
    expect(button).toHaveTextContent(H.buttonActive);
    fireEvent.click(button);

    expect(vi.mocked(openProStatus)).toHaveBeenCalled();
    expect(vi.mocked(analytics.proHeaderClick)).not.toHaveBeenCalled();
  });

  it('is absent when checkout is not configured', () => {
    vi.stubEnv('VITE_DODO_CHECKOUT_URL', '');
    renderAt('/');

    expect(screen.queryByRole('button', { name: H.aria })).toBeNull();
  });
});
