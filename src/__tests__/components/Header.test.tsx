import { Header } from '@/components/Header';
import { AppState } from '@/core/types';
import { fireEvent, renderWithRouter, screen, waitFor } from '@/__tests__/test-utils';
import { beforeEach, vi } from 'vitest';
import commonEN from '@/locales/en/common.json';

// react-i18next is already mocked globally in vitest.setup.ts

// Mock next-themes with controllable state
const mockSetTheme = vi.fn();
const mockTheme = 'light';

vi.mock('next-themes', () => ({
  useTheme: () => ({
    get theme() {
      return mockTheme;
    },
    setTheme: mockSetTheme,
  }),
}));

// Mock analytics
vi.mock('@/lib/analytics', () => ({
  analytics: {
    themeToggle: vi.fn(),
    clearData: vi.fn(),
  },
}));

// Mock LanguageSwitcher component
vi.mock('@/components/LanguageSwitcher', () => ({
  LanguageSwitcher: () => <div data-testid="language-switcher">LanguageSwitcher</div>,
}));

describe('HeaderV2', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render without crashing', () => {
    renderWithRouter(<Header />);

    const header = screen.getByRole('banner');
    expect(header).toBeInTheDocument();
  });

  // v1.8 · 06: the Pro button sits in the header on every page.
  it('should render the Pro button', () => {
    vi.stubEnv('VITE_DODO_CHECKOUT_URL', 'https://checkout.dodopayments.com/buy/pdt_x');
    renderWithRouter(<Header />);

    expect(screen.getByRole('button', { name: commonEN.pro.header.button })).toBeInTheDocument();
    vi.unstubAllEnvs();
  });

  it('should render brand logo and wordmark', () => {
    renderWithRouter(<Header />);

    expect(screen.getByRole('img', { name: 'SafeUnfollow logo' })).toBeInTheDocument();
    // Logo text should be visible
    expect(screen.getByText('SafeUnfollow')).toBeInTheDocument();
    expect(screen.getByText('.app')).toBeInTheDocument();
  });

  it('should render the logo as a link to /', () => {
    renderWithRouter(<Header />);

    const logoLink = screen.getByRole('link', { name: commonEN.header.logoAria });
    expect(logoLink).toHaveAttribute('href', '/');
  });

  // Prerendered pages are inert until React hydrates, so navigation now goes through a
  // real <a href> (PrefixedLink), not a onClick/onKeyDown handler. An anchor's Enter-key
  // behavior is native browser behavior, not something this component implements — there
  // is no component-level behavior left to assert here beyond the href check above, so
  // the old "Enter key" test is deleted rather than retargeted.

  // The toggle names the theme in force (here light), not the one a press leads to:
  // it said "Dark Mode" in light and "Light Mode" in dark, while a press from dark
  // goes to system.
  it('should render theme toggle button', () => {
    renderWithRouter(<Header />);

    const themeButton = screen.getByTitle(commonEN.theme.light);
    expect(themeButton).toBeInTheDocument();
  });

  it('should move from the theme in force to the next one in the cycle', () => {
    renderWithRouter(<Header />);

    fireEvent.click(screen.getByTitle(commonEN.theme.light));

    expect(mockSetTheme).toHaveBeenCalledWith('dark');
  });

  it('should render language switcher', () => {
    renderWithRouter(<Header />);

    expect(screen.getByTestId('language-switcher')).toBeInTheDocument();
  });

  describe('when hasData is false', () => {
    it('should render upload button', () => {
      renderWithRouter(<Header hasData={false} />);
      expect(screen.getByText(commonEN.buttons.uploadFile)).toBeInTheDocument();
    });

    it('should render the upload control as a link to /upload', () => {
      renderWithRouter(<Header hasData={false} />);

      const uploadLink = screen.getByRole('link', { name: commonEN.buttons.uploadFile });
      expect(uploadLink).toHaveAttribute('href', '/upload');
    });

    // On /upload the link leads nowhere new, and a fill made it a third "upload" button beside
    // the page's own control (Lumen, 2026-12-21). It says "you are here" with an outline.
    it('marks the upload link as the current page with an outline, not a fill', () => {
      renderWithRouter(<Header hasData={false} activeScreen={AppState.UPLOAD} />);

      const uploadLink = screen.getByRole('link', { name: commonEN.buttons.uploadFile });
      expect(uploadLink).toHaveAttribute('aria-current', 'page');
      expect(uploadLink).not.toHaveClass('bg-primary');
      expect(uploadLink).toHaveClass('text-primary-strong');
    });

    it('leaves the upload link unmarked on other pages', () => {
      renderWithRouter(<Header hasData={false} />);

      const uploadLink = screen.getByRole('link', { name: commonEN.buttons.uploadFile });
      expect(uploadLink).not.toHaveAttribute('aria-current');
    });
  });

  describe('when hasData is true', () => {
    it('should render view results button', () => {
      renderWithRouter(<Header hasData={true} />);

      expect(screen.getByText(commonEN.buttons.viewResults)).toBeInTheDocument();
    });

    it('should render delete button', () => {
      renderWithRouter(<Header hasData={true} />);

      expect(screen.getByText(commonEN.buttons.delete)).toBeInTheDocument();
    });

    it('should render the view results control as a link to /results', () => {
      renderWithRouter(<Header hasData={true} />);

      const viewResultsLink = screen.getByRole('link', { name: commonEN.buttons.viewResults });
      expect(viewResultsLink).toHaveAttribute('href', '/results');
    });

    it('should highlight view results button when activeScreen is RESULTS', () => {
      renderWithRouter(<Header hasData={true} activeScreen={AppState.RESULTS} />);

      const viewResultsLink = screen.getByRole('link', { name: commonEN.buttons.viewResults });
      expect(viewResultsLink).toHaveClass('bg-primary', 'text-primary-foreground');
      expect(viewResultsLink).not.toHaveClass('text-white');
    });

    it('should open delete confirmation dialog when delete button is clicked', async () => {
      renderWithRouter(<Header hasData={true} />);

      const deleteButton = screen.getByText(commonEN.buttons.delete).closest('button');
      fireEvent.click(deleteButton!);

      // Dialog should appear with title (lazy-loaded chunk)
      expect(await screen.findByText(commonEN.header.clearDataTitle)).toBeInTheDocument();
      expect(screen.getByText(commonEN.header.clearDataDescription)).toBeInTheDocument();
    });

    it('should render cancel and confirm buttons in delete dialog', async () => {
      renderWithRouter(<Header hasData={true} />);

      const deleteButton = screen.getByText(commonEN.buttons.delete).closest('button');
      fireEvent.click(deleteButton!);

      await screen.findByRole('alertdialog');
      // Dialog should have action buttons (cancel and delete data)
      const buttons = screen.getAllByRole('button');
      expect(buttons.length).toBeGreaterThan(0);
    });

    it('should keep Tab focus inside the delete dialog', async () => {
      renderWithRouter(<Header hasData={true} />);
      fireEvent.click(screen.getByText(commonEN.buttons.delete).closest('button')!);

      const dialog = await screen.findByRole('alertdialog');
      const cancel = screen.getByText(commonEN.buttons.cancel).closest('button')!;
      const confirm = screen.getByText(commonEN.buttons.clearData).closest('button')!;
      expect(document.activeElement).toBe(cancel);

      fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
      expect(document.activeElement).toBe(confirm);

      fireEvent.keyDown(dialog, { key: 'Tab' });
      expect(document.activeElement).toBe(cancel);
      expect(dialog.contains(document.activeElement)).toBe(true);
    });

    // velum-cdpo 2026-12-01: a delete that can fail must say so, and say it where the
    // reader asked for it — the dialog stays, and the page does not move on.
    it('should keep the dialog open and say the data was not deleted when clearing fails', async () => {
      const onClear = vi.fn().mockResolvedValue(false);
      renderWithRouter(<Header hasData={true} onClear={onClear} />);
      fireEvent.click(screen.getByText(commonEN.buttons.delete).closest('button')!);
      fireEvent.click((await screen.findByText(commonEN.buttons.clearData)).closest('button')!);

      expect(await screen.findByRole('alert')).toHaveTextContent(commonEN.header.clearDataFailed);
      expect(screen.getByRole('alertdialog')).toBeInTheDocument();
      expect(onClear).toHaveBeenCalledTimes(1);
    });

    // Radix returns focus to a DialogTrigger; this dialog has none, so without an explicit
    // return focus lands on <body> and a keyboard reader starts over from the top.
    it('should return focus to the Delete button when the dialog is cancelled', async () => {
      renderWithRouter(<Header hasData={true} />);
      const del = screen.getByText(commonEN.buttons.delete).closest('button')!;
      fireEvent.click(del);
      await screen.findByRole('alertdialog');

      fireEvent.click(screen.getByText(commonEN.buttons.cancel).closest('button')!);

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      await waitFor(() => expect(document.activeElement).toBe(del));
    });

    // While the delete runs, closing the dialog would hide its outcome: a failure set after
    // Cancel lands in a closed dialog and is reset by the next open.
    it('should disable Cancel while the delete is in flight', async () => {
      const onClear = vi.fn(() => new Promise<boolean>(() => {}));
      renderWithRouter(<Header hasData={true} onClear={onClear} />);
      fireEvent.click(screen.getByText(commonEN.buttons.delete).closest('button')!);
      fireEvent.click((await screen.findByText(commonEN.buttons.clearData)).closest('button')!);

      await waitFor(() =>
        expect(screen.getByText(commonEN.buttons.cancel).closest('button')).toBeDisabled()
      );
    });

    it('should close the dialog once clearing succeeded', async () => {
      const onClear = vi.fn().mockResolvedValue(true);
      renderWithRouter(<Header hasData={true} onClear={onClear} />);
      fireEvent.click(screen.getByText(commonEN.buttons.delete).closest('button')!);
      fireEvent.click((await screen.findByText(commonEN.buttons.clearData)).closest('button')!);

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });

  describe('when rendered under a language prefix', () => {
    it('should carry the /ru prefix on both the logo and the upload link', () => {
      renderWithRouter(<Header hasData={false} />, { initialEntries: ['/ru'] });

      const logoLink = screen.getByRole('link', { name: commonEN.header.logoAria });
      const uploadLink = screen.getByRole('link', { name: commonEN.buttons.uploadFile });

      // No trailing slash: wrangler.jsonc drops trailing slashes, so "/ru/" would cost the
      // browser a redirect during the pre-hydration window. PrefixedLink special-cases `to="/"`.
      expect(logoLink).toHaveAttribute('href', '/ru');
      expect(uploadLink).toHaveAttribute('href', '/ru/upload');
    });
  });

  it('should have sticky positioning', () => {
    renderWithRouter(<Header />);

    const header = screen.getByRole('banner');
    expect(header).toHaveClass('sticky', 'top-0');
  });

  it('should have proper z-index for overlay behavior', () => {
    renderWithRouter(<Header />);

    const header = screen.getByRole('banner');
    expect(header).toHaveClass('z-[80]');
  });
});
