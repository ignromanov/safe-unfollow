import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import commonEN from '@/locales/en/common.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock(commonEN));

import { ProStatusDialog } from '@/components/pro/ProStatusDialog';
import { resetUnlockCache, storeLicense } from '@/lib/export/unlock';

const S = commonEN.pro.status;

describe('ProStatusDialog', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('says Pro is active and names no end date', () => {
    render(<ProStatusDialog open onOpenChange={vi.fn()} onEnterKey={vi.fn()} />);

    const dialog = screen.getByRole('dialog', { name: S.title });
    expect(dialog).toHaveTextContent(S.body);
    expect(dialog.textContent).not.toMatch(/\d{1,2}[./]\d{1,2}[./]\d{2,4}|\d{4}/);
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

    expect(screen.getByRole('link', { name: S.portal })).toHaveAttribute(
      'href',
      'https://customer.dodopayments.com/login/bus_123'
    );
  });

  it('shows no portal link without a business id', () => {
    vi.stubEnv('VITE_DODO_BUSINESS_ID', '');
    render(<ProStatusDialog open onOpenChange={vi.fn()} onEnterKey={vi.fn()} />);

    expect(screen.queryByRole('link', { name: S.portal })).toBeNull();
  });
});
