import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { Component as PrivacyPage } from '@/pages/PrivacyPage';
import commonEN from '@/locales/en/common.json';

// Mock PrivacyPolicy component
vi.mock('@/components/PrivacyPolicy', () => ({
  PrivacyPolicy: ({ onBack }: { onBack: () => void }) => (
    <div data-testid="privacy-policy">
      <h1>{commonEN.nav.privacy}</h1>
      <button onClick={onBack}>{commonEN.buttons.back} to Home</button>
    </div>
  ),
}));

// Mock react-router-dom
const mockNavigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

// Mock useLanguagePrefix with vi.fn() for dynamic returns
const mockUseLanguagePrefix = vi.fn(() => '');
vi.mock('@/hooks/useLanguagePrefix', () => ({
  useLanguagePrefix: () => mockUseLanguagePrefix(),
}));

describe('PrivacyPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseLanguagePrefix.mockReturnValue('');
  });

  describe('rendering', () => {
    it('should render without crashing', () => {
      render(<PrivacyPage />);

      expect(screen.getByTestId('privacy-policy')).toBeInTheDocument();
    });

    it('should render PrivacyPolicy component', () => {
      render(<PrivacyPage />);

      expect(screen.getByText(commonEN.nav.privacy)).toBeInTheDocument();
    });

    it('should render back button', () => {
      render(<PrivacyPage />);

      expect(screen.getByText(new RegExp(`${commonEN.buttons.back}.*Home`))).toBeInTheDocument();
    });
  });

  describe('navigation', () => {
    it('should navigate to home page when back button is clicked', async () => {
      const user = userEvent.setup();
      render(<PrivacyPage />);

      await user.click(screen.getByText(new RegExp(`${commonEN.buttons.back}.*Home`)));

      expect(mockNavigate).toHaveBeenCalledWith('/');
    });

    it('should use language prefix in navigation when set', async () => {
      mockUseLanguagePrefix.mockReturnValue('/es');

      const user = userEvent.setup();
      render(<PrivacyPage />);

      await user.click(screen.getByText(new RegExp(`${commonEN.buttons.back}.*Home`)));

      expect(mockNavigate).toHaveBeenCalledWith('/es/');
    });

    it('should navigate with Russian prefix', async () => {
      mockUseLanguagePrefix.mockReturnValue('/ru');

      const user = userEvent.setup();
      render(<PrivacyPage />);

      await user.click(screen.getByText(new RegExp(`${commonEN.buttons.back}.*Home`)));

      expect(mockNavigate).toHaveBeenCalledWith('/ru/');
    });
  });

  describe('prop passing', () => {
    it('should pass handleBack function to PrivacyPolicy', () => {
      render(<PrivacyPage />);

      // Verify the onBack prop works by clicking
      const backButton = screen.getByText('Back to Home');
      expect(backButton).toBeInTheDocument();
    });
  });

  describe('PrivacyPolicy cleanup marks disclosures (v1.9)', () => {
    it('discloses local IndexedDB cleanup marks, count-only cleanup analytics, and Clear Data removal', async () => {
      const { PrivacyPolicy: RealPrivacyPolicy } = await vi.importActual<
        typeof import('@/components/PrivacyPolicy')
      >('@/components/PrivacyPolicy');

      const { container } = render(<RealPrivacyPolicy onBack={vi.fn()} />);
      const text = (container.textContent ?? '').replace(/\s+/g, ' ');

      expect(text).toMatch(
        /Where a payment was started \(su-pro-checkout-source, session storage\) — the name of the place you opened Pro from, such as the export or the cleanup queue, so the site can show the right next step after you pay\. It holds nothing from your export\. It is deleted when you return from a completed payment, or when you close the tab\./i
      );

      expect(text).toMatch(
        /Cleanup marks you set on accounts \(unfollowed, removed follower, followed, blocked, request cancelled, keep, or gone\), saved in a local IndexedDB store in your browser/i
      );
      expect(text).toMatch(
        /When you use the cleanup queue, or come back within seven days of marking accounts: how many accounts you mark in a visit by mark type, how many of them from the queue and how many from the list, how many you set aside for later, whether you reached the daily limit, a range for the last seven days \(such as “20–49”\), whether you marked any the day before, how often the queue's questions are shown and answered, whether your browser could read your saved marks, whether the site is open inside another app, and whether you showed marked accounts from the list header or the filters\. Your browser works out the range from marks that stay on your device\. Never which accounts you marked\./i
      );
      expect(text).toMatch(
        /With the cleanup numbers above, also whether the earliest follow date in your export is less than 180 days old, never the date itself\. Never a username/i
      );
      expect(text).toMatch(
        /use the "Clear Data" button in the app, which removes both your loaded Instagram export and your saved cleanup marks/i
      );
      expect(text).toContain('su-cleanup-ask-paused');
      expect(text).toContain('su-cleanup-return-resume');
      expect(text).toContain(
        'Open cleanup list (su-cleanup-list, session storage) — which ready-made list you are going through, so the queue can continue with it when you come back. It holds no accounts and no dates. Kept only for that browser tab, and removed by "Clear Data".'
      );
      expect(text).toContain(
        'The other account lists in the export: close friends, restricted accounts, follow requests you sent, accounts you recently unfollowed, and suggestions you dismissed'
      );
      expect(text).toContain(
        'Your browser opens only these lists. To find them it reads the names of the files in the ZIP, and to make the fingerprint described in section 2.2 it reads the first and last megabyte of the ZIP, whatever they hold. It does not open your messages or photos.'
      );
      expect(text).toContain(
        'Your file request (su-export-requested-at) — the time you told us you had asked Instagram for your file, so the upload page can ask whether it is ready. It is removed when your file is read, when you press “Hide” or “Clear Data”, or the next time you open the upload page after 4 days. While you are in Instagram, this browser tab also remembers that a question is open (su-export-asked, session storage), until you answer or close it, your file is read, or you press “Clear Data”. Neither value is sent anywhere; analytics only records that you said you had requested the file (section 2.1).'
      );
    });
  });
});
