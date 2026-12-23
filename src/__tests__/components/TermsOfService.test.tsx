import { vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import commonEN from '@/locales/en/common.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock(commonEN));

import { TermsOfService } from '@/components/TermsOfService';
import exportTypesSource from '@/lib/export/types.ts?raw';

describe('TermsOfService', () => {
  const defaultProps = {
    onBack: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('rendering', () => {
    it('should render without crashing', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(screen.getByRole('article')).toBeInTheDocument();
    });

    it('should render Terms of Service heading', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(
        screen.getByRole('heading', { level: 1, name: 'Terms of Service' })
      ).toBeInTheDocument();
    });

    it('should render last updated date', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(screen.getByText('Last updated: December 22, 2026')).toBeInTheDocument();
    });
  });

  describe('TL;DR section', () => {
    it('should render TL;DR heading', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(screen.getByText('TL;DR — Key Points')).toBeInTheDocument();
    });

    it('should render key points', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(screen.getByText('Free to Use')).toBeInTheDocument();
      expect(screen.getByText('Your Responsibility')).toBeInTheDocument();
      expect(screen.getByText('No Warranties')).toBeInTheDocument();
      expect(screen.getByText('Not Affiliated')).toBeInTheDocument();
    });

    it('should mention the AGPL-3.0 license', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(screen.getByText(/open-source under the AGPL-3.0 license/)).toBeInTheDocument();
    });
  });

  describe('terms sections', () => {
    it('should render Acceptance of Terms section', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(screen.getByText('1. Acceptance of Terms')).toBeInTheDocument();
    });

    it('should render Description of Service section', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(screen.getByText('2. Description of Service')).toBeInTheDocument();
    });

    it('should render User Responsibilities section', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(screen.getByText('3. User Responsibilities')).toBeInTheDocument();
    });

    it('should render Instagram Data section', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(screen.getByText('4. Instagram Data and Third-Party Services')).toBeInTheDocument();
    });

    it('should render Intellectual Property section', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(screen.getByText('5. Intellectual Property')).toBeInTheDocument();
    });

    it('should render Disclaimer of Warranties section', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(screen.getByText('6. Disclaimer of Warranties')).toBeInTheDocument();
    });

    it('should render Limitation of Liability section', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(screen.getByText('7. Limitation of Liability')).toBeInTheDocument();
    });

    it('should render Contact section', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(screen.getByText('13. Contact')).toBeInTheDocument();
    });
  });

  // The Pro sheet promises a refund at the moment of purchase (see
  // pro.sheet.refund in common.json). A promise made in the checkout UI and absent from
  // the Terms is one a buyer can hold against us, and the Terms are where the
  // binding version belongs. Same reasoning as the AdSense (§5.3) and affiliate
  // (§5.4) disclosures pinned in PrivacyPolicy.test: a promise that can be
  // silently deleted is not a promise. The window and the address are pinned
  // separately because either can drift out of step with the sheet on its own.
  //
  // v1.8 (velum-cdpo, В5, 07d): the window is 14 days for passes, and a purchase
  // of the one-time export made before the release keeps the 30 days it was sold
  // with — both windows are stated, and each is pinned.
  describe('refund promise', () => {
    it('should state the refund window in the Terms, not only on the Pro sheet', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(screen.getByText(/2\.1 Pro Passes and Refunds/i)).toBeInTheDocument();
      expect(screen.getByText(/within 14 days of your purchase/i)).toBeInTheDocument();
      expect(screen.getByText(/refund it in full/i)).toBeInTheDocument();
    });

    it('should keep the 30-day window for the one-time export sold before passes', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(
        screen.getByText(/If you bought the one-time export, your purchase keeps/)
      ).toHaveTextContent(/keeps the terms it was sold under, including its 30-day refund window/i);
    });

    // The keys sold as the one-time export were raised to 30 activations in Dodo
    // (operator, 2026-12-01). The limit lives in Dodo; this clause is its promise.
    it('should tell a buyer of the one-time export how many browsers the key covers', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(
        screen.getByText(/If you bought the one-time export, your purchase keeps/)
      ).toHaveTextContent(/It works in up to 30 browsers\./);
    });

    // The clause has no cut-off date. The one-time export stops being sold when the
    // pass release goes live, so a date can only drift from that moment: a $7 sale
    // between the date and the retirement would fall under no clause (velum-cdpo).
    it('should not tie the one-time export clause to a calendar date', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(
        screen.getByText(/If you bought the one-time export, your purchase keeps/)
      ).not.toHaveTextContent(/\bbefore\b/i);
    });

    it('should route refunds to the address the Pro sheet gives the buyer', () => {
      render(<TermsOfService {...defaultProps} />);

      const refundLink = screen.getByRole('link', { name: 'refunds@safeunfollow.app' });
      expect(refundLink).toHaveAttribute('href', 'mailto:refunds@safeunfollow.app');
    });
  });

  // §2.1 is the contract for what a pass buys. Every clause is read from under its
  // heading rather than found by its wording, so a rewrite that drops a term goes
  // red instead of passing vacuously.
  describe('Pro pass clause', () => {
    function passClause(): string {
      const heading = screen.getByRole('heading', { name: /2\.1 Pro Passes and Refunds/ });
      const parts: string[] = [];
      for (
        let node = heading.nextElementSibling;
        node && node.tagName === 'P';
        node = node.nextElementSibling
      ) {
        parts.push(node.textContent ?? '');
      }
      if (parts.length === 0) throw new Error('§2.1 has no clause after its heading');
      return parts.join(' ').replace(/\s+/g, ' ');
    }

    it('should sell a fixed term that never renews', () => {
      render(<TermsOfService {...defaultProps} />);

      const clause = passClause();
      expect(clause).toMatch(/30 days or one year from the date of purchase/);
      expect(clause).toMatch(/does not renew and you are never charged again/);
    });

    it('should state the activation limit per pass, in browsers rather than devices', () => {
      render(<TermsOfService {...defaultProps} />);

      const clause = passClause();
      expect(clause).toMatch(
        /up to 3 browsers on a 30-day pass and up to 30 browsers on a one-year pass/
      );
      // The entitlement is one activation per browser profile (velum-cdpo В5 §7).
      expect(clause).not.toMatch(/\bdevices?\b/i);
    });

    it('should quote no amount, because the price is shown before paying', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(passClause()).not.toMatch(/\$\s?\d/);
      expect(passClause()).toMatch(/The price is shown before you pay/);
    });

    // The licence covers every export format, and earlier buyers keep access to
    // the HTML report. A clause that names only some formats sells the licence as
    // narrower than it is. Until v1.8 this gate banned format names outright;
    // velum-cdpo's §2.1 lists them, so the gate now asks for the whole set, read
    // from the closed ExportFormat union — a format added there and not here
    // turns this red.
    it('should name every export format the product sells, or none', () => {
      render(<TermsOfService {...defaultProps} />);

      const union = /export type ExportFormat = ([^;]+);/.exec(exportTypesSource)?.[1] ?? '';
      const formats = [...union.matchAll(/'([a-z]+)'/g)].map(match => match[1]!.toUpperCase());
      expect(formats.length, 'read the ExportFormat union').toBeGreaterThan(1);

      const clause = passClause();
      const named = formats.filter(format => new RegExp('\\b' + format + '\\b').test(clause));
      expect(
        [0, formats.length],
        '§2.1 names ' + named.join(', ') + ' of ' + formats.join(', ')
      ).toContain(named.length);
      expect(clause).not.toMatch(/\b(PDF|spreadsheet)\b/i);
    });
  });

  describe('summary and liability', () => {
    it('should describe Pro in the TL;DR without a price', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(
        screen.getByText(/is an optional pass you pay for once, for a fixed term/)
      ).toBeInTheDocument();
    });

    it('should name no $7 price anywhere in the Terms', () => {
      const { container } = render(<TermsOfService {...defaultProps} />);

      expect(container.textContent).not.toMatch(/\$\s?7\b/);
    });

    it('should cap liability at what the buyer paid, not at zero for a free service', () => {
      const { container } = render(<TermsOfService {...defaultProps} />);

      expect(container.textContent).not.toMatch(/provided free of charge/);
      expect(
        screen.getByText(/limited to the amount you paid us for Pro in the 12 months/)
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          /Nothing in these Terms limits any right you have under consumer protection law/
        )
      ).toBeInTheDocument();
    });
  });

  describe('content details', () => {
    it('should mention that service processes data locally', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(
        screen.getByText(
          /Processes Instagram data export files \(ZIP format\) entirely in your browser/
        )
      ).toBeInTheDocument();
    });

    it('should mention never transmitting data to servers', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(
        screen.getByText(/Never transmits your Instagram data to any server/)
      ).toBeInTheDocument();
    });

    it('should render contact email link', () => {
      render(<TermsOfService {...defaultProps} />);

      const emailLink = screen.getByRole('link', { name: 'hello@safeunfollow.app' });
      expect(emailLink).toBeInTheDocument();
      expect(emailLink).toHaveAttribute('href', 'mailto:hello@safeunfollow.app');
    });

    it('should render GitHub link', () => {
      render(<TermsOfService {...defaultProps} />);

      const githubLink = screen.getByRole('link', { name: /GitHub/ });
      expect(githubLink).toBeInTheDocument();
      expect(githubLink).toHaveAttribute('href', 'https://github.com/ignromanov/safe-unfollow');
      expect(githubLink).toHaveAttribute('target', '_blank');
      expect(githubLink).toHaveAttribute('rel', 'noopener noreferrer');
    });

    it('should render acceptance notice', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(
        screen.getByText(
          /By using SafeUnfollow\.app, you acknowledge that you have read, understood/
        )
      ).toBeInTheDocument();
    });
  });

  describe('§5.2 trademarks', () => {
    // The AGPL carve-out must reserve the bare name a fork would take, not only the
    // domain: velum-cdpo, decisions/2026-12-02-velum-cdpo-the-brand-rename-stands-in-the-terms-*.
    it('reserves both the bare SafeUnfollow mark and SafeUnfollow.app', () => {
      render(<TermsOfService {...defaultProps} />);

      const heading = screen.getByRole('heading', { name: '5.2 Trademarks' });
      const clause = heading.nextElementSibling?.textContent ?? '';
      expect(clause).toMatch(/SafeUnfollow(?!\.app)/);
      expect(clause).toContain('SafeUnfollow.app');
      expect(clause).toContain('not to our trademarks');
    });
  });

  describe('back button', () => {
    it('should render back button', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(screen.getByRole('button', { name: /back to home/i })).toBeInTheDocument();
    });

    it('should call onBack when back button is clicked', async () => {
      const user = userEvent.setup();
      render(<TermsOfService {...defaultProps} />);

      await user.click(screen.getByRole('button', { name: /back to home/i }));

      expect(defaultProps.onBack).toHaveBeenCalledTimes(1);
    });

    it('should not call onBack on initial render', () => {
      render(<TermsOfService {...defaultProps} />);

      expect(defaultProps.onBack).not.toHaveBeenCalled();
    });
  });
});
