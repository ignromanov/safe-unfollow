import { fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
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

  // ProChip Yours: the word stays "Pro"; the fill, the filled spark and the
  // accessible name carry the state.
  it('shows the filled chip, names the state and opens the status for a Pro owner', () => {
    storeLicense(
      '38b1460a-5104-4067-a91d-77b872934d51',
      'f90ec370-fd83-46a5-8bbd-44a241e78665',
      'year'
    );
    render(<ProHeaderButton />);

    const button = screen.getByRole('button', { name: H.activeAria });
    expect(button).toHaveTextContent(/^Pro$/);
    expect(button.querySelector('.pro-chip-yours')).not.toBeNull();
    fireEvent.click(button);

    expect(vi.mocked(openProStatus)).toHaveBeenCalled();
    expect(vi.mocked(openProSheet)).not.toHaveBeenCalled();
  });

  // Prerendered and on the hydration frame the status is unknown: localStorage is
  // not read yet. The chip waits busy, neither sold nor owned, rather than offering
  // Pro to an owner and then flipping to the filled chip.
  it('prerenders a busy chip until the browser has read the status', () => {
    storeLicense(
      '38b1460a-5104-4067-a91d-77b872934d51',
      'f90ec370-fd83-46a5-8bbd-44a241e78665',
      'year'
    );

    const html = renderToString(<ProHeaderButton />);

    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain('pro-chip-yours');
  });

  it('is not busy once the status is read', () => {
    render(<ProHeaderButton />);

    expect(screen.getByRole('button', { name: H.button })).not.toHaveAttribute('aria-busy');
  });

  it('is absent when checkout is not configured', () => {
    vi.stubEnv('VITE_DODO_CHECKOUT_URL', '');
    render(<ProHeaderButton />);

    expect(screen.queryByRole('button', { name: H.button })).toBeNull();
  });

  // shrink-0: at 320px a shrinking button let the chip overlap the language switch.
  it('gives the header button a 44px touch target that does not shrink', () => {
    render(<ProHeaderButton />);

    const { className } = screen.getByRole('button', { name: H.button });
    expect(className).toContain('min-h-11');
    expect(className).toContain('shrink-0');
  });
});
