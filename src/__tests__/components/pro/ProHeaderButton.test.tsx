import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import commonEN from '@/locales/en/common.json';

vi.mock('@/lib/pro/pro-sheet-opener', () => ({ openProSheet: vi.fn(), openProStatus: vi.fn() }));

import { ProHeaderButton } from '@/components/pro/ProHeaderButton';
import { resetUnlockCache, storeLicense } from '@/lib/export/unlock';
import { pageOf } from '@/lib/pro/pro-page';
import { openProSheet, openProStatus } from '@/lib/pro/pro-sheet-opener';

const H = commonEN.pro.header;

describe('pageOf', () => {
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
});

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

  it('opens the Pro sheet from the header for a reader without Pro', () => {
    render(<ProHeaderButton />);

    fireEvent.click(screen.getByRole('button', { name: H.button }));

    expect(vi.mocked(openProSheet)).toHaveBeenCalledWith('header');
  });

  it('shows Pro ✓ and opens the status for a Pro owner', () => {
    storeLicense(
      '38b1460a-5104-4067-a91d-77b872934d51',
      'f90ec370-fd83-46a5-8bbd-44a241e78665',
      'year'
    );
    render(<ProHeaderButton />);

    fireEvent.click(screen.getByRole('button', { name: H.buttonActive }));

    expect(vi.mocked(openProStatus)).toHaveBeenCalled();
    expect(vi.mocked(openProSheet)).not.toHaveBeenCalled();
  });

  it('is absent when checkout is not configured', () => {
    vi.stubEnv('VITE_DODO_CHECKOUT_URL', '');
    render(<ProHeaderButton />);

    expect(screen.queryByRole('button', { name: H.button })).toBeNull();
  });

  it('gives the header button a 44px touch target', () => {
    render(<ProHeaderButton />);

    expect(screen.getByRole('button', { name: H.button }).className).toContain('min-h-11');
  });
});
