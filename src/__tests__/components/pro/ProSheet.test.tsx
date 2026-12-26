import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import commonEN from '@/locales/en/common.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock(commonEN));

const hook = vi.hoisted(() => ({
  startCheckout: vi.fn(),
  resetCheckout: vi.fn(),
  checkoutState: 'idle' as 'idle' | 'opening' | 'failed',
}));
vi.mock('@/hooks/useProExport', () => ({
  useProExport: () => ({
    isEnabled: true,
    isUnlocked: false,
    checkoutState: hook.checkoutState,
    startCheckout: hook.startCheckout,
    resetCheckout: hook.resetCheckout,
  }),
}));
vi.mock('@/lib/stats/pro-events', () => ({
  SOON_FEATURES: ['suggestions', 'smart_lists'],
  proTelemetry: {
    featureInterest: vi.fn(),
    soonExpand: vi.fn(),
    planSelect: vi.fn(),
    paywallView: vi.fn(),
    paywallDismiss: vi.fn(),
  },
}));

import { ProSheet, type ProSheetProps } from '@/components/pro/ProSheet';
import { formatPassPrice } from '@/lib/export/pro-plans';
import { SUPPORT_EMAIL } from '@/lib/export/support-email';
import { proTelemetry } from '@/lib/stats/pro-events';

const S = commonEN.pro.sheet;
/** The pay button names the chosen pass's price (PR #344: "Pay <price>"). */
const payLabel = (plan: 'month' | 'year'): string =>
  S.pay.replace('{{pass}}', S.plan[plan]).replace('{{price}}', formatPassPrice(plan, 'en'));
const PAY = new RegExp(`^${S.pay.replace('{{pass}}', '.+').replace('{{price}}', '.+')}$`);

function renderSheet(overrides: Partial<ProSheetProps> = {}) {
  const props: ProSheetProps = {
    open: true,
    onOpenChange: vi.fn(),
    source: 'header',
    onManualEntry: vi.fn(),
    ...overrides,
  };
  return { props, ...render(<ProSheet {...props} />) };
}

describe('ProSheet', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hook.checkoutState = 'idle';
  });

  it.each([
    ['header', S.title.header, S.subtitle.header],
    ['expired', S.title.expired, S.subtitle.expired],
    ['export', S.title.export, S.subtitle.export],
    ['ads', S.title.ads, S.subtitle.ads],
    ['quota', S.title.quota, S.subtitle.quota.replace('{{limit}}', '10')],
    ['sort', S.title.sort, S.subtitle.sort],
  ] as const)('titles the sheet by where it was opened from (%s)', (source, title, subtitle) => {
    renderSheet({ source });

    expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument();
    expect(screen.getByText(subtitle)).toBeInTheDocument();
  });

  // The header entry is a tap on the Pro chip, so a title that reads "Pro" says
  // nothing the reader did not already see: the six ways in get six headlines.
  it('gives every way in its own headline, none of them the chip', () => {
    const titles = (['header', 'expired', 'export', 'ads', 'quota', 'sort'] as const).map(
      source => {
        const { unmount } = renderSheet({ source });
        const name = screen.getByRole('dialog').getAttribute('aria-labelledby');
        const title = name ? document.getElementById(name)?.textContent : null;
        unmount();
        return title;
      }
    );

    expect(new Set(titles).size).toBe(6);
    expect(titles).not.toContain('Pro');
  });

  // Velum В5: the refund promise is stated where the buyer pays, with the address
  // as a link (the mailto the old paywall split out of export.paywall.refund).
  it('states the refund window above pay, with the address as a mailto link', () => {
    renderSheet();

    const link = screen.getByRole('link', { name: SUPPORT_EMAIL });
    expect(link).toHaveAttribute('href', `mailto:${SUPPORT_EMAIL}`);
    const line = link.closest('p') as HTMLElement;
    expect(line).toHaveTextContent(S.refund.replace('{{email}}', SUPPORT_EMAIL));
    const pay = screen.getByRole('button', { name: PAY });
    expect(pay.parentElement).not.toContainElement(line);
    expect(line.compareDocumentPosition(pay) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('lists what Pro includes today', () => {
    renderSheet();

    expect(screen.getByText(S.included.export)).toBeInTheDocument();
    expect(screen.getByText(S.included.cleanup)).toBeInTheDocument();
    expect(screen.getByText(S.included.sort)).toBeInTheDocument();
    expect(screen.getByText(S.included.adFree)).toBeInTheDocument();
  });

  it('lists the two soon features in order, each expandable with one interest event', async () => {
    const user = userEvent.setup();
    renderSheet();
    // Folded into one row so the passes and pay fit a phone; opening it is not interest.
    const summary = screen.getByRole('button', { name: S.soonSummary });
    expect(summary).toHaveAttribute('aria-expanded', 'false');
    await user.click(summary);
    expect(summary).toHaveAttribute('aria-expanded', 'true');
    expect(vi.mocked(proTelemetry.featureInterest)).not.toHaveBeenCalled();
    const order = ['suggestions', 'smart_lists'] as const;
    const soonListId = summary.getAttribute('aria-controls');
    const soonList = soonListId ? document.getElementById(soonListId) : null;
    expect(soonList).not.toBeNull();
    expect(within(soonList as HTMLElement).getAllByRole('listitem')).toHaveLength(2);
    const rows = order.map(feature =>
      screen.getByRole('button', { name: new RegExp(S.soon[feature].title.replace(/[“”]/g, '.')) })
    );

    for (let i = 1; i < rows.length; i++) {
      expect(
        rows[i - 1].compareDocumentPosition(rows[i]) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    }

    await user.click(rows[1]);
    expect(rows[1]).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(S.soon.smart_lists.hint)).toBeInTheDocument();
    expect(vi.mocked(proTelemetry.featureInterest)).toHaveBeenCalledWith('smart_lists');

    await user.click(rows[1]);
    expect(rows[1]).toHaveAttribute('aria-expanded', 'false');
    expect(vi.mocked(proTelemetry.featureInterest)).toHaveBeenCalledTimes(1);
  });

  it('preselects the 30-day pass and prices both from formatPassPrice', () => {
    renderSheet();

    const month = screen.getByRole('radio', { name: new RegExp(S.plan.month) });
    const year = screen.getByRole('radio', { name: new RegExp(S.plan.year) });
    expect(month).toBeChecked();
    expect(year).not.toBeChecked();
    expect(screen.getByText(formatPassPrice('month', 'en'))).toBeInTheDocument();
    expect(screen.getByText(formatPassPrice('year', 'en'))).toBeInTheDocument();
    expect(screen.getByText(S.terms)).toBeInTheDocument();
    expect(screen.getByText(S.currencyNote)).toBeInTheDocument();
  });

  it('reports a pass choice and pays for the chosen pass', async () => {
    const user = userEvent.setup();
    renderSheet({ source: 'export', rowCount: 8930 });

    await user.click(screen.getByRole('radio', { name: new RegExp(S.plan.year) }));
    expect(vi.mocked(proTelemetry.planSelect)).toHaveBeenCalledWith('year');

    await user.click(screen.getByRole('button', { name: PAY }));
    expect(hook.startCheckout).toHaveBeenCalledWith('en', 'year', 'export', 8930, undefined);
  });

  // Review Focus 1: from the header there is no list, so no row count anywhere.
  it('checks out from the header with no row count', async () => {
    const user = userEvent.setup();
    renderSheet({ source: 'header' });

    await user.click(screen.getByRole('button', { name: PAY }));

    expect(hook.startCheckout).toHaveBeenCalledWith('en', 'month', 'header', undefined, undefined);
    expect(vi.mocked(proTelemetry.paywallView)).toHaveBeenCalledWith(
      'en',
      'header',
      undefined,
      undefined
    );
  });

  it('counts one view per opening', () => {
    const { rerender, props } = renderSheet({ source: 'ads' });
    rerender(<ProSheet {...props} />);

    expect(vi.mocked(proTelemetry.paywallView)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(proTelemetry.paywallView)).toHaveBeenCalledWith(
      'en',
      'ads',
      undefined,
      undefined
    );
  });

  it('acknowledges the press while checkout opens, and says the export stays here', () => {
    hook.checkoutState = 'opening';
    renderSheet();

    const pay = screen.getByRole('button', { name: S.opening });
    expect(pay).toBeDisabled();
    expect(pay).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('status')).toHaveTextContent(S.handoff.export);
  });

  // The card after pressing pay words what stays in the browser by what is being bought.
  it.each([
    ['quota', S.handoff.cleanup],
    ['export', S.handoff.export],
    // ads and the general way in share the export line (velum-cdpo, 2026-12-15).
    ['ads', S.handoff.export],
    ['header', S.handoff.export],
  ] as const)('words the checkout-opening card by its purpose (%s)', (source, line) => {
    hook.checkoutState = 'opening';
    renderSheet({ source });

    expect(screen.getByRole('status')).toHaveTextContent(line);
  });

  // The denominator of `pro_feature_interest`: a folded list nobody opened is not "no interest".
  it('counts the first opening of the soon list once per sheet, even across a failed checkout', async () => {
    const user = userEvent.setup();
    const { rerender, props } = renderSheet({ source: 'ads' });
    const summary = () => screen.getByRole('button', { name: S.soonSummary });
    expect(vi.mocked(proTelemetry.soonExpand)).not.toHaveBeenCalled();

    await user.click(summary());
    await user.click(summary());
    await user.click(summary());
    expect(vi.mocked(proTelemetry.soonExpand)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(proTelemetry.soonExpand)).toHaveBeenCalledWith('ads');

    // The list leaves while checkout opens and is drawn folded again when it fails.
    hook.checkoutState = 'opening';
    rerender(<ProSheet {...props} />);
    hook.checkoutState = 'failed';
    rerender(<ProSheet {...props} />);
    await user.click(summary());
    expect(vi.mocked(proTelemetry.soonExpand)).toHaveBeenCalledTimes(1);
  });

  it('names a cause when checkout did not open', () => {
    hook.checkoutState = 'failed';
    renderSheet();

    const pay = screen.getByRole('button', { name: S.failed });
    expect(pay).toBeEnabled();
    // The longest label in the sheet: unwrapped, it pushed every row past the phone's edge.
    expect(pay.className).toContain('whitespace-normal');
    expect(pay.className).not.toContain('whitespace-nowrap');
    expect(screen.getByRole('dialog').className).toContain('grid-cols-[minmax(0,1fr)]');
    expect(screen.getByRole('alert')).toHaveTextContent(S.failedCause);
    // Error TEXT uses destructive-text: destructive is 3.7:1 on the dark background.
    expect(screen.getByRole('alert').className).toContain('text-destructive-text');
  });

  // Review Focus 2: a dismiss mid-redirect clears the checkout state too.
  it('reports a dismissal and resets checkout when closed', async () => {
    const user = userEvent.setup();
    const { props } = renderSheet({ source: 'export', rowCount: 42 });

    await user.click(screen.getByRole('button', { name: S.close }));

    expect(vi.mocked(proTelemetry.paywallDismiss)).toHaveBeenCalledWith(
      'en',
      'export',
      'month',
      expect.any(Number),
      42,
      undefined
    );
    expect(hook.resetCheckout).toHaveBeenCalled();
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  // Opened from the free receipt (E01): counted apart, and only then.
  it('marks a view and a dismissal opened from the receipt', async () => {
    const user = userEvent.setup();
    renderSheet({ source: 'export', rowCount: 42, afterSave: true });

    await user.click(screen.getByRole('button', { name: S.close }));

    expect(vi.mocked(proTelemetry.paywallView)).toHaveBeenCalledWith('en', 'export', 42, true);
    expect(vi.mocked(proTelemetry.paywallDismiss)).toHaveBeenCalledWith(
      'en',
      'export',
      'month',
      expect.any(Number),
      42,
      true
    );
  });

  it('reports the pass selected at closing and the time since the sheet opened', async () => {
    const user = userEvent.setup();
    const now = vi.spyOn(performance, 'now').mockReturnValue(1_000);
    try {
      renderSheet({ source: 'quota' });
      await user.click(screen.getByRole('radio', { name: new RegExp(S.plan.year) }));
      now.mockReturnValue(5_200);
      await user.click(screen.getByRole('button', { name: S.close }));
    } finally {
      now.mockRestore();
    }

    expect(vi.mocked(proTelemetry.paywallDismiss)).toHaveBeenCalledExactlyOnceWith(
      'en',
      'quota',
      'year',
      4_200,
      undefined,
      undefined
    );
  });

  // Without it the receipt button's views could be counted and its payments could not.
  it('hands the same mark to a checkout begun in that sheet', async () => {
    const user = userEvent.setup();
    renderSheet({ source: 'export', rowCount: 42, afterSave: true });

    await user.click(screen.getByRole('button', { name: PAY }));

    expect(hook.startCheckout).toHaveBeenCalledWith('en', 'month', 'export', 42, true);
  });

  // Review Focus 3: entering a key is a purchase path, not a refusal.
  it('hands over to key entry without counting a dismissal', async () => {
    const user = userEvent.setup();
    const { props } = renderSheet();

    await user.click(screen.getByRole('button', { name: S.havePurchase }));

    expect(props.onManualEntry).toHaveBeenCalled();
    expect(vi.mocked(proTelemetry.paywallDismiss)).not.toHaveBeenCalled();
  });

  it('shows no date, countdown or struck-through price', () => {
    const { container } = renderSheet();
    const text = within(document.body).getByRole('dialog').textContent ?? '';

    expect(text).not.toMatch(/\d{1,2}[./]\d{1,2}[./]\d{2,4}/);
    expect(text).not.toMatch(/left|осталось/i);
    expect(document.querySelector('s, del')).toBeNull();
    expect(container.ownerDocument.body.innerHTML).not.toContain('line-through');
  });

  it('names the chosen pass price on the pay button', async () => {
    const user = userEvent.setup();
    renderSheet();

    expect(screen.getByRole('button', { name: payLabel('month') })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: new RegExp(S.plan.year) }));
    expect(screen.getByRole('button', { name: payLabel('year') })).toBeInTheDocument();
  });

  // The passes are pinned with pay: under the fold, a phone showed one price on the
  // button and no sign that there was a choice (v1.9.2, iPhone with browser bars).
  it('pins both passes, the terms, pay and the key link; the trust line scrolls above', () => {
    renderSheet();

    const pay = screen.getByRole('button', { name: PAY });
    const bar = pay.parentElement as HTMLElement;
    expect(bar.className).toContain('sticky');
    expect(bar).toContainElement(screen.getByRole('button', { name: S.havePurchase }));
    const passes = screen.getAllByRole('radio');
    expect(passes).toHaveLength(2);
    for (const node of [...passes, screen.getByText(S.terms)]) {
      expect(bar).toContainElement(node);
      expect(node.compareDocumentPosition(pay) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    for (const node of [screen.getByText(S.currencyNote), screen.getByText(S.handoff.export)]) {
      expect(bar).not.toContainElement(node);
      expect(node.compareDocumentPosition(pay) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  // ProPaywallSheet (design system): the CTA is 52px, above the 48px touch floor.
  it('gives the pay button a 52px touch target', () => {
    renderSheet();

    expect(screen.getByRole('button', { name: PAY }).className).toContain('min-h-13');
  });

  // The reason you came leads: the first benefit row is the one on the Pro tint.
  it.each([
    ['header', S.included.export],
    ['export', S.included.export],
    ['ads', S.included.adFree],
    ['quota', S.included.cleanup],
    ['sort', S.included.sort],
  ] as const)('leads with the benefit the %s entry came for', (source, lead) => {
    renderSheet({ source });

    const first = screen.getAllByRole('listitem')[0];
    expect(first).toHaveTextContent(lead);
    expect(first.className).toContain('bg-pro-bg');
  });

  it('reflects the young-account daily limit (5) in quota subtitle and cleanup benefit row', () => {
    renderSheet({ source: 'quota', dailyLimit: 5 });

    expect(screen.getByText(S.subtitle.quota.replace('{{limit}}', '5'))).toBeInTheDocument();
    const first = screen.getAllByRole('listitem')[0];
    expect(first).toHaveTextContent(S.value.cleanupNow.replace('{{limit}}', '5'));
    expect(first).toHaveTextContent(S.value.cleanupPro);
  });

  it('keeps the trust line on screen before checkout opens', () => {
    renderSheet();

    expect(screen.getByText(S.handoff.export)).toBeVisible();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  // v1.8 · 06: the sheet stays up while key entry's chunk loads, so the link says so.
  it('keeps "Already purchased?" busy while key entry loads, and says when it failed', () => {
    const { rerender, props } = renderSheet({ manualEntry: 'loading' });
    expect(screen.getByRole('button', { name: S.havePurchase })).toHaveAttribute(
      'aria-busy',
      'true'
    );

    rerender(<ProSheet {...props} manualEntry="failed" />);
    expect(screen.getByRole('alert')).toHaveTextContent(commonEN.pro.loadFailed);
  });
});
