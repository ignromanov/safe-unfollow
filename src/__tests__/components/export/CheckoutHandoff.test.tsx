import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock(resultsEN));

import { CheckoutHandoff } from '@/components/export/CheckoutHandoff';
import type { PassPlan } from '@/lib/export/pro-plans';
import { Dialog, DialogContent } from '@/components/ui/dialog';

/**
 * Mounted inside a Dialog because that is the component's actual contract: it
 * is a dialog body, and its heading is the accessible name Radix gives the
 * dialog while the redirect is in flight. Rendering it bare would be testing
 * something the product never renders.
 */
function renderHandoff(rows = 8930, plan: PassPlan = 'month') {
  return render(
    <Dialog open onOpenChange={vi.fn()}>
      <DialogContent>
        <CheckoutHandoff rows={rows} plan={plan} />
      </DialogContent>
    </Dialog>
  );
}

describe('CheckoutHandoff', () => {
  it('should state the privacy claim we can actually keep', () => {
    renderHandoff();

    expect(screen.getByText(/stays in this browser/i)).toBeInTheDocument();
  });

  // The narrow claim is the true one and the only one worth making here. The
  // blanket denials are false on this site — it serves ads and loads a third
  // party's checkout — and `src/__tests__/docs/monetization-claims.test.ts`
  // bans them in prose for the same reason.
  it('should not widen the claim into one the product cannot keep', () => {
    renderHandoff();

    expect(screen.queryByText(/no third-party|no tracking|no ads/i)).not.toBeInTheDocument();
  });

  it('should say what is being bought, in the reader own number format', () => {
    renderHandoff();

    // "accounts", not "rows": the reader's unit everywhere else in the flow.
    expect(screen.getByText(/8,930 accounts/)).toBeInTheDocument();
    expect(screen.getByText(/report \+ CSV \+ JSON/)).toBeInTheDocument();
  });

  // We do not verify the processor's method list per country. Showing icons we
  // cannot guarantee — to an audience 26.8% of which is Indonesian — is the
  // bet that loses trust at the redirect, so the absence is stated instead.
  it('should state the absence of payment methods rather than guessing at them', () => {
    renderHandoff();

    expect(screen.getByText(/shown on the next page/i)).toBeInTheDocument();
    expect(screen.queryByAltText(/visa|mastercard|qris/i)).not.toBeInTheDocument();
  });

  // One price everywhere since v1.8: the pass price in dollars, whatever the
  // timezone says. Jakarta is stubbed because it used to resolve to rupiah.
  it('should quote the chosen pass in dollars wherever the reader is', () => {
    vi.spyOn(Intl, 'DateTimeFormat').mockReturnValue({
      resolvedOptions: () => ({ timeZone: 'Asia/Jakarta' }),
    } as unknown as Intl.DateTimeFormat);

    renderHandoff(8930, 'year');

    expect(screen.getByText(/\$19\.99/)).toBeInTheDocument();
    expect(screen.queryByText(/Rp|₹|₱|€/)).not.toBeInTheDocument();

    vi.restoreAllMocks();
  });

  // Surface ownership, pinned. The browser cap and the refund are terms of the
  // deal and belong to the paywall, which the reader was on one tap ago and
  // which still shows them underneath. Restating them here would put the same
  // two sentences on the screen twice in a row.
  it('should leave the deal terms to the paywall that still shows them', () => {
    renderHandoff();

    expect(screen.queryByText(/3 browsers/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/refund/i)).not.toBeInTheDocument();
  });
});
