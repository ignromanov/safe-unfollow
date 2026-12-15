import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import commonEN from '@/locales/en/common.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock(commonEN));
vi.mock('@/lib/export/pro-validation', () => ({ revalidateNow: vi.fn() }));

import { ProStatusDialog } from '@/components/pro/ProStatusDialog';
import { revalidateNow, type ValidationOutcome } from '@/lib/export/pro-validation';
import { resetUnlockCache, storeLicense } from '@/lib/export/unlock';
import { applyProNow } from '@/lib/pro/apply-pro-now';

const S = commonEN.pro.status;

describe('ProStatusDialog', () => {
  beforeEach(() => {
    vi.mocked(revalidateNow).mockReset().mockResolvedValue('valid');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    document.documentElement.classList.remove('su-pro-checking');
  });

  // v1.8 · 06: opening "Your Pro" asks Dodo whether the key is still active on
  // this browser, and both the sheet and the header chip show that it is asking.
  describe('checks the key when it opens', () => {
    const deferred = () => {
      let resolve: (outcome: ValidationOutcome) => void = () => {};
      vi.mocked(revalidateNow).mockReturnValue(
        new Promise<ValidationOutcome>(done => {
          resolve = done;
        })
      );
      return (outcome: ValidationOutcome) => act(async () => resolve(outcome));
    };

    it('asks once, and says it is checking until the answer arrives', async () => {
      const settle = deferred();
      render(<ProStatusDialog open onOpenChange={vi.fn()} onEnterKey={vi.fn()} />);

      expect(revalidateNow).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('status')).toHaveTextContent(S.checking);
      expect(document.documentElement.classList.contains('su-pro-checking')).toBe(true);

      await settle('valid');

      expect(screen.getByRole('status')).not.toHaveTextContent(S.checking);
      expect(document.documentElement.classList.contains('su-pro-checking')).toBe(false);
    });

    it('closes when the check ends the key, so the lapsed banner can say so', async () => {
      const settle = deferred();
      const onOpenChange = vi.fn();
      render(<ProStatusDialog open onOpenChange={onOpenChange} onEnterKey={vi.fn()} />);

      await settle('revoked');

      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('stays open and stops checking when Dodo cannot be reached', async () => {
      const settle = deferred();
      const onOpenChange = vi.fn();
      render(<ProStatusDialog open onOpenChange={onOpenChange} onEnterKey={vi.fn()} />);

      await settle('unchecked');

      expect(onOpenChange).not.toHaveBeenCalled();
      expect(screen.getByRole('status')).not.toHaveTextContent(S.checking);
    });

    it('asks nothing while closed', () => {
      render(<ProStatusDialog open={false} onOpenChange={vi.fn()} onEnterKey={vi.fn()} />);

      expect(revalidateNow).not.toHaveBeenCalled();
    });
  });

  it('says Pro is active and names no end date', () => {
    render(<ProStatusDialog open onOpenChange={vi.fn()} onEnterKey={vi.fn()} />);

    const dialog = screen.getByRole('dialog', { name: S.title });
    expect(dialog).toHaveTextContent(S.body);
    expect(dialog.textContent).not.toMatch(/\d{1,2}[./]\d{1,2}[./]\d{2,4}|\d{4}/);
  });

  it('lists export, cleanup queue, and ad-free states', () => {
    render(<ProStatusDialog open onOpenChange={vi.fn()} onEnterKey={vi.fn()} />);

    expect(
      screen.getByText(commonEN.pro.sheet.included.export).nextElementSibling
    ).toHaveTextContent(S.state.export);
    expect(
      screen.getByText(commonEN.pro.sheet.included.cleanup).nextElementSibling
    ).toHaveTextContent(S.state.cleanup);
    expect(
      screen.getByText(commonEN.pro.sheet.included.adFree).nextElementSibling
    ).toHaveTextContent(S.state.adFree);
  });

  // ProStatus: the pass, and the key masked to its last four, never in full.
  it('names the pass and shows the key masked', () => {
    storeLicense('aaaabbbb-cccc-dddd-eeee-ffffffffwxyz', 'instance', 'year');
    try {
      render(<ProStatusDialog open onOpenChange={vi.fn()} onEnterKey={vi.fn()} />);

      const dialog = screen.getByRole('dialog', { name: S.title });
      expect(dialog).toHaveTextContent(S.meta.replace('{{plan}}', commonEN.pro.sheet.plan.year));
      expect(dialog).toHaveTextContent('••••••••wxyz');
      expect(dialog).not.toHaveTextContent('aaaabbbb');
    } finally {
      localStorage.clear();
      resetUnlockCache();
    }
  });

  it('offers another key', async () => {
    const onEnterKey = vi.fn();
    render(<ProStatusDialog open onOpenChange={vi.fn()} onEnterKey={onEnterKey} />);

    await userEvent.setup().click(screen.getByRole('button', { name: S.otherKey }));

    expect(onEnterKey).toHaveBeenCalled();
  });

  it('links the customer portal when the business id is configured', () => {
    vi.stubEnv('VITE_DODO_BUSINESS_ID', 'bus_123');
    vi.stubEnv('VITE_DODO_CHECKOUT_URL', 'https://checkout.dodopayments.com/buy/pdt_x');
    render(<ProStatusDialog open onOpenChange={vi.fn()} onEnterKey={vi.fn()} />);

    expect(screen.getByRole('link', { name: new RegExp(S.portal) })).toHaveAttribute(
      'href',
      'https://customer.dodopayments.com/login/bus_123'
    );
  });

  it('shows no portal link without a business id', () => {
    vi.stubEnv('VITE_DODO_BUSINESS_ID', '');
    render(<ProStatusDialog open onOpenChange={vi.fn()} onEnterKey={vi.fn()} />);

    expect(screen.queryByRole('link', { name: new RegExp(S.portal) })).toBeNull();
  });

  it('keeps "Enter another key" busy while key entry loads, and says when it failed', () => {
    const { rerender } = render(
      <ProStatusDialog open onOpenChange={vi.fn()} onEnterKey={vi.fn()} manualEntry="loading" />
    );
    expect(screen.getByRole('button', { name: S.otherKey })).toHaveAttribute('aria-busy', 'true');

    rerender(
      <ProStatusDialog open onOpenChange={vi.fn()} onEnterKey={vi.fn()} manualEntry="failed" />
    );
    expect(screen.getByRole('alert')).toHaveTextContent(commonEN.pro.loadFailed);
  });
  // velum-cdpo В5 §2: where Pro was just activated, the ad scripts had already loaded and are
  // only hidden, so "not loaded" is not true yet. The flag is applyProNow's own, never
  // window.__suPro, which the <head> script sets on every Pro load. Order matters: the
  // flag is page state, and nothing earlier in this file calls applyProNow.
  describe('the ad-free value', () => {
    const adFreeValue = () =>
      screen.getByText(commonEN.pro.sheet.included.adFree).nextElementSibling;

    afterEach(() => {
      document.documentElement.classList.remove('su-pro');
      delete window.__suPro;
    });

    it('reads "not loaded" when Pro came from the <head> script', () => {
      window.__suPro = true;

      render(<ProStatusDialog open onOpenChange={vi.fn()} onEnterKey={vi.fn()} />);

      expect(adFreeValue()).toHaveTextContent(S.state.adFree);
    });

    it('reads "off after a reload" once Pro was turned on in this page', () => {
      applyProNow();

      render(<ProStatusDialog open onOpenChange={vi.fn()} onEnterKey={vi.fn()} />);

      expect(adFreeValue()).toHaveTextContent(S.state.adFreeNextLoad);
      expect(adFreeValue()).not.toHaveTextContent(S.state.adFree);
    });
  });
});
