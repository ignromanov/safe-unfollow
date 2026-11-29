import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import commonEN from '@/locales/en/common.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock(commonEN));

import { ProStatusDialog } from '@/components/pro/ProStatusDialog';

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
