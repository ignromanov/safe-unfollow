import { vi, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, renderWithRouter, screen, within } from '@/__tests__/test-utils';
import uploadEN from '@/locales/en/upload.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';
import { paintedContrast, WCAG_AA_NORMAL } from '@tests/utils/contrast';

vi.mock('react-i18next', () => createI18nMock(uploadEN));

import { useLocation } from 'react-router-dom';

import { DiagnosticErrorScreen } from '@/components/DiagnosticErrorScreen';
import { NON_ENGLISH_LANGUAGES } from '@/config/languages';
import type { DiagnosticErrorCode, ParseWarning } from '@/core/types';
import { SAME_PATH_PUSH } from '@/hooks/useGuideDialog';
import { analytics } from '@/lib/analytics';
import { guideHrefForError } from '@/lib/errors/wizard-routing';

/** Reports the state of the entry the router is standing on. */
function EntryStateProbe() {
  const { state } = useLocation();
  return <span data-testid="entry-state">{JSON.stringify(state) ?? ''}</span>;
}

// Mock analytics
vi.mock('@/lib/analytics', () => ({
  analytics: {
    diagnosticErrorView: vi.fn(),
    diagnosticErrorRetry: vi.fn(),
    diagnosticErrorHelp: vi.fn(),
    diagnosticErrorReportIssue: vi.fn(),
    diagnosticErrorCopyDetails: vi.fn(),
  },
}));

describe('DiagnosticErrorScreen', () => {
  const mockOnTryAgain = vi.fn();
  const mockOnOpenWizard = vi.fn();
  const mockOnBack = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  // The screen replaces the uploader in place, and the page keeps its scroll position: a file
  // picked from a button lower down left the screen's headline above the top of a phone screen.
  it('brings its own top into view when it appears', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const { container } = renderWithRouter(<DiagnosticErrorScreen errorCode="NOT_ZIP" />);
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'start' });
    expect(scrollIntoView.mock.contexts[0]).toBe(container.firstElementChild);
  });

  describe('rendering with different error codes', () => {
    it('should render NOT_ZIP error', () => {
      renderWithRouter(<DiagnosticErrorScreen errorCode="NOT_ZIP" />);

      expect(screen.getByText('Not a ZIP File')).toBeInTheDocument();
      expect(
        screen.getByText(
          'Please upload the ZIP archive from Instagram, not a folder or other file type.'
        )
      ).toBeInTheDocument();
    });

    it('should render HTML_FORMAT error', () => {
      renderWithRouter(<DiagnosticErrorScreen errorCode="HTML_FORMAT" />);

      expect(screen.getByText(uploadEN.diagnostic.errors.HTML_FORMAT.title)).toBeInTheDocument();
      expect(screen.getByText(uploadEN.diagnostic.errors.HTML_FORMAT.message)).toBeInTheDocument();
    });

    it('should render NOT_INSTAGRAM_EXPORT error', () => {
      renderWithRouter(<DiagnosticErrorScreen errorCode="NOT_INSTAGRAM_EXPORT" />);

      expect(screen.getByText('Not an Instagram Export')).toBeInTheDocument();
      expect(
        screen.getByText("This ZIP file doesn't appear to be an Instagram data export.")
      ).toBeInTheDocument();
    });

    it('should render INCOMPLETE_EXPORT error', () => {
      renderWithRouter(<DiagnosticErrorScreen errorCode="INCOMPLETE_EXPORT" />);

      expect(screen.getByText('Incomplete Export')).toBeInTheDocument();
      expect(
        screen.getByText('The export is missing the "Followers and following" data.')
      ).toBeInTheDocument();
    });

    it('should render NO_DATA_FILES error', () => {
      renderWithRouter(<DiagnosticErrorScreen errorCode="NO_DATA_FILES" />);

      expect(screen.getByText('No Follower Data Found')).toBeInTheDocument();
      expect(
        screen.getByText(
          'Could not find following.json or followers files in the expected location.'
        )
      ).toBeInTheDocument();
    });

    it('should render MISSING_FOLLOWING error', () => {
      renderWithRouter(<DiagnosticErrorScreen errorCode="MISSING_FOLLOWING" />);

      expect(screen.getByText('Missing Following Data')).toBeInTheDocument();
      expect(
        screen.getByText('following.json not found — cannot detect who you follow.')
      ).toBeInTheDocument();
    });

    it('should render MISSING_FOLLOWERS error', () => {
      renderWithRouter(<DiagnosticErrorScreen errorCode="MISSING_FOLLOWERS" />);

      expect(screen.getByText('Missing Followers Data')).toBeInTheDocument();
      expect(
        screen.getByText('followers_*.json files not found — cannot detect who follows you.')
      ).toBeInTheDocument();
    });

    it('should render UNKNOWN error', () => {
      renderWithRouter(<DiagnosticErrorScreen errorCode="UNKNOWN" />);

      expect(screen.getByText('Upload Error')).toBeInTheDocument();
      expect(
        screen.getByText('An unexpected error occurred while processing your file.')
      ).toBeInTheDocument();
    });

    it('should render UNKNOWN error with custom message', () => {
      renderWithRouter(
        <DiagnosticErrorScreen errorCode="UNKNOWN" errorMessage="Custom error message" />
      );

      expect(screen.getByText('Upload Error')).toBeInTheDocument();
      expect(screen.getByText('Custom error message')).toBeInTheDocument();
    });
  });

  describe('error title and description', () => {
    it('should display error title in heading', () => {
      renderWithRouter(<DiagnosticErrorScreen errorCode="HTML_FORMAT" />);

      const heading = screen.getByRole('heading', { level: 2 });
      expect(heading).toHaveTextContent(uploadEN.diagnostic.errors.HTML_FORMAT.title);
    });

    it('should display "How to fix this" section', () => {
      renderWithRouter(<DiagnosticErrorScreen errorCode="NOT_ZIP" />);

      // diagnostic.howToFix translation
      expect(screen.getByText(uploadEN.diagnostic.howToFix)).toBeInTheDocument();
      // Fix instructions for NOT_ZIP
      expect(screen.getByText(uploadEN.diagnostic.errors.NOT_ZIP.fix)).toBeInTheDocument();
    });
  });

  describe('action buttons', () => {
    it('should render "Try Again" button when onTryAgain is provided', () => {
      renderWithRouter(<DiagnosticErrorScreen errorCode="NOT_ZIP" onTryAgain={mockOnTryAgain} />);

      // diagnostic.tryAgain translation
      const tryAgainButton = screen.getByText(uploadEN.diagnostic.tryAgain);
      expect(tryAgainButton).toBeInTheDocument();

      fireEvent.click(tryAgainButton);
      expect(mockOnTryAgain).toHaveBeenCalledTimes(1);
    });

    it('should not render "Try Again" button when onTryAgain is not provided', () => {
      renderWithRouter(<DiagnosticErrorScreen errorCode="NOT_ZIP" />);

      expect(screen.queryByText(uploadEN.diagnostic.tryAgain)).not.toBeInTheDocument();
    });

    it('should render "Show Where I Went Wrong" link when onOpenWizard is provided', () => {
      // NOT_ZIP is not recoverable, so the wizard control keeps its original
      // label and is the secondary action. It is a real link now — navigation
      // comes from its href (PrefixedLink), not from calling onOpenWizard.
      renderWithRouter(
        <DiagnosticErrorScreen errorCode="NOT_ZIP" onOpenWizard={mockOnOpenWizard} />
      );

      // diagnostic.showMistakes translation
      const showMistakesLink = screen.getByRole('link', { name: uploadEN.diagnostic.showMistakes });
      expect(showMistakesLink).toHaveAttribute('href', '/upload?guide=1');

      fireEvent.click(showMistakesLink);
      expect(analytics.diagnosticErrorHelp).toHaveBeenCalledWith('NOT_ZIP');
    });

    it('should not render wizard link when onOpenWizard is not provided', () => {
      renderWithRouter(<DiagnosticErrorScreen errorCode="NOT_ZIP" />);

      expect(screen.queryByText(uploadEN.diagnostic.showMistakes)).not.toBeInTheDocument();
    });
  });

  describe('action hierarchy', () => {
    const show = (errorCode: DiagnosticErrorCode, path = '/upload') =>
      renderWithRouter(
        <DiagnosticErrorScreen
          errorCode={errorCode}
          onTryAgain={mockOnTryAgain}
          onOpenWizard={mockOnOpenWizard}
        />,
        { initialEntries: [path] }
      );

    it('puts the guide link second to the retry', () => {
      show('WORKER_CRASHED');

      const actions = screen.getByRole('group', { name: uploadEN.diagnostic.actionsLabel });
      const link = within(actions).getByRole('link', { name: uploadEN.diagnostic.showMistakes });
      expect(link).toHaveAttribute('href', '/upload?guide=1');
      expect(link).not.toHaveClass('bg-primary');
      expect(
        within(actions).getByRole('button', { name: uploadEN.diagnostic.tryAgain })
      ).toHaveClass('bg-primary');
    });

    it.each([
      ['FILE_TOO_LARGE', uploadEN.diagnostic.tryAgain],
      ['TOO_MANY_ENTRIES', uploadEN.diagnostic.tryAgain],
      ['HTML_FORMAT', uploadEN.diagnostic.chooseDifferentFile],
    ] as const)('%s: no guide link, and "%s" is the main action', (code, label) => {
      show(code);

      const actions = screen.getByRole('group', { name: uploadEN.diagnostic.actionsLabel });
      expect(within(actions).queryByRole('link')).toBeNull();
      expect(within(actions).getByRole('button', { name: label })).toHaveClass('bg-primary');
    });

    it('never calls it a retry when the same file cannot work', () => {
      show('HTML_FORMAT');
      expect(screen.queryByText(uploadEN.diagnostic.tryAgain)).not.toBeInTheDocument();
    });

    it('carries the locale prefix into the guide link', () => {
      show('MISSING_FOLLOWERS', '/ar/upload');
      expect(screen.getByRole('link', { name: uploadEN.diagnostic.showMistakes })).toHaveAttribute(
        'href',
        '/ar/upload?step=dateRange'
      );
    });
  });

  describe('a big file that is not an export may be one part of a split one', () => {
    const { fixLarge } = uploadEN.diagnostic.errors.NOT_INSTAGRAM_EXPORT;
    const GB = 1024 ** 3;

    it.each([
      [GB + 1, true],
      [GB, false],
      [undefined, false],
    ])('%s bytes: says so is %s', (size, shown) => {
      renderWithRouter(
        <DiagnosticErrorScreen errorCode="NOT_INSTAGRAM_EXPORT" fileSizeBytes={size} />
      );
      expect(screen.queryByText(fixLarge) !== null).toBe(shown);
    });

    it('says nothing about parts when the failure is another one', () => {
      renderWithRouter(<DiagnosticErrorScreen errorCode="CORRUPTED_ZIP" fileSizeBytes={GB + 1} />);
      expect(screen.queryByText(fixLarge)).toBeNull();
    });
  });

  describe('the history entry the guide link pushes', () => {
    // useGuideDialog pops that entry when the reader closes the guide, and it
    // can only know to do so if the pusher says the push stayed on this page.
    // No handler of ours runs on the way — the anchor navigates by itself.
    const code: DiagnosticErrorCode = 'NOT_INSTAGRAM_EXPORT';
    const href = guideHrefForError('', code)!;
    const entryState = () => screen.getByTestId('entry-state').textContent;

    it('marks it as a same-path push when the guide opens on this very page', () => {
      renderWithRouter(
        <>
          <DiagnosticErrorScreen errorCode={code} onOpenWizard={mockOnOpenWizard} />
          <EntryStateProbe />
        </>,
        { initialEntries: [href.split('?')[0]] }
      );

      fireEvent.click(screen.getByRole('link', { name: uploadEN.diagnostic.showMistakes }));

      expect(entryState()).toBe(JSON.stringify({ ...SAME_PATH_PUSH, source: 'error' }));
    });

    it('leaves it unmarked when the same screen renders on another route, but still names the gesture', () => {
      // ResultsPage renders this screen too, and there the link is a real
      // navigation away. Popping it on close would undo the move the reader
      // asked for and drop them back on the failed results page.
      //
      // The gesture is named all the same, and that is the whole distinction:
      // the mark is about Back behaviour, the name is about which of the four
      // buckets the opening lands in. Sending only the mark left this half of
      // the surface — the same component, the same button, the same recovery
      // intent — counted as a plain URL visit, mixed in with the docs and FAQ
      // arrivals that `'error'` exists to be told apart from.
      renderWithRouter(
        <>
          <DiagnosticErrorScreen errorCode={code} onOpenWizard={mockOnOpenWizard} />
          <EntryStateProbe />
        </>,
        { initialEntries: ['/results'] }
      );

      fireEvent.click(screen.getByRole('link', { name: uploadEN.diagnostic.showMistakes }));

      expect(entryState()).toBe(JSON.stringify({ source: 'error' }));
      expect(entryState()).not.toContain('pushedOntoSamePath');
    });

    // The two cases above both stand at the English root, where the prefix is
    // '' — so a same-path comparison that lost the prefix would pass them
    // anyway, and did, while every prefixed locale silently went unmarked. The
    // list is derived, not written out: a locale added tomorrow is bound the
    // day it appears.
    it.each(NON_ENGLISH_LANGUAGES)('marks it the same under the /%s prefix', lang => {
      renderWithRouter(
        <>
          <DiagnosticErrorScreen errorCode={code} onOpenWizard={mockOnOpenWizard} />
          <EntryStateProbe />
        </>,
        { initialEntries: [`/${lang}${href.split('?')[0]}`] }
      );

      fireEvent.click(screen.getByRole('link', { name: uploadEN.diagnostic.showMistakes }));

      expect(entryState()).toBe(JSON.stringify({ ...SAME_PATH_PUSH, source: 'error' }));
    });
  });

  describe('parseWarnings integration', () => {
    it('should extract error from parseWarnings', () => {
      const parseWarnings: ParseWarning[] = [
        {
          code: 'HTML_FORMAT',
          message: 'Export is in HTML format',
          severity: 'error',
        },
      ];

      renderWithRouter(<DiagnosticErrorScreen parseWarnings={parseWarnings} />);

      expect(screen.getByText(uploadEN.diagnostic.errors.HTML_FORMAT.title)).toBeInTheDocument();
      // Message is now translated via i18n, so the JSON translation is shown instead of raw parser message
      expect(screen.getByText(uploadEN.diagnostic.errors.HTML_FORMAT.message)).toBeInTheDocument();
    });

    it('should prioritize errorCode over parseWarnings', () => {
      const parseWarnings: ParseWarning[] = [
        {
          code: 'HTML_FORMAT',
          message: 'Export is in HTML format',
          severity: 'error',
        },
      ];

      renderWithRouter(<DiagnosticErrorScreen errorCode="NOT_ZIP" parseWarnings={parseWarnings} />);

      expect(screen.getByText('Not a ZIP File')).toBeInTheDocument();
      expect(
        screen.queryByText(uploadEN.diagnostic.errors.HTML_FORMAT.title)
      ).not.toBeInTheDocument();
    });

    it('should fallback to UNKNOWN when no error in parseWarnings', () => {
      const parseWarnings: ParseWarning[] = [
        {
          code: 'SOME_WARNING',
          message: 'Just a warning',
          severity: 'warning',
        },
      ];

      renderWithRouter(<DiagnosticErrorScreen parseWarnings={parseWarnings} />);

      expect(screen.getByText('Upload Error')).toBeInTheDocument();
    });

    it('should fallback to UNKNOWN when no props provided', () => {
      renderWithRouter(<DiagnosticErrorScreen />);

      expect(screen.getByText('Upload Error')).toBeInTheDocument();
    });
  });

  describe('all error codes render without crashing', () => {
    const errorCodes: DiagnosticErrorCode[] = [
      'NOT_ZIP',
      'HTML_FORMAT',
      'NOT_INSTAGRAM_EXPORT',
      'INCOMPLETE_EXPORT',
      'NO_DATA_FILES',
      'MISSING_FOLLOWING',
      'MISSING_FOLLOWERS',
      'UNKNOWN',
    ];

    it.each(errorCodes)('should render %s error without crashing', errorCode => {
      const { container } = renderWithRouter(
        <DiagnosticErrorScreen
          errorCode={errorCode}
          onTryAgain={mockOnTryAgain}
          onOpenWizard={mockOnOpenWizard}
          onBack={mockOnBack}
        />
      );

      expect(container).toBeInTheDocument();
      // Should have error card with proper structure
      expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();
      expect(screen.getByText(uploadEN.diagnostic.howToFix)).toBeInTheDocument();
      // HTML_FORMAT is recoverable: the primary action is "choose a different
      // file", not "try again" — see the "action hierarchy" describe block.
      const primaryLabel =
        errorCode === 'HTML_FORMAT'
          ? uploadEN.diagnostic.chooseDifferentFile
          : uploadEN.diagnostic.tryAgain;
      expect(screen.getByText(primaryLabel)).toBeInTheDocument();
    });
  });

  describe('Report Issue functionality', () => {
    const reportableErrors: DiagnosticErrorCode[] = [
      'CORRUPTED_ZIP',
      'JSON_PARSE_ERROR',
      'INVALID_DATA_STRUCTURE',
      'WORKER_TIMEOUT',
      'WORKER_INIT_ERROR',
      'WORKER_CRASHED',
      'INDEXEDDB_ERROR',
      'IDB_NOT_SUPPORTED',
      'IDB_PERMISSION_DENIED',
      'CRYPTO_NOT_AVAILABLE',
      'UNKNOWN',
    ];

    const userFixableErrors: DiagnosticErrorCode[] = [
      'NOT_ZIP',
      'HTML_FORMAT',
      'NOT_INSTAGRAM_EXPORT',
      'INCOMPLETE_EXPORT',
      'NO_DATA_FILES',
      'MISSING_FOLLOWING',
      'MISSING_FOLLOWERS',
      'ZIP_ENCRYPTED',
      'EMPTY_FILE',
      'FILE_TOO_LARGE',
      'QUOTA_EXCEEDED',
      'UPLOAD_CANCELLED',
      'NETWORK_ERROR',
    ];

    it.each(reportableErrors)('should show Report Issue link for %s', errorCode => {
      renderWithRouter(<DiagnosticErrorScreen errorCode={errorCode} />);

      expect(screen.getByText(uploadEN.diagnostic.reportIssue)).toBeInTheDocument();
    });

    it.each(userFixableErrors)('should NOT show Report Issue for %s', errorCode => {
      renderWithRouter(<DiagnosticErrorScreen errorCode={errorCode} />);

      expect(screen.queryByText(uploadEN.diagnostic.reportIssue)).not.toBeInTheDocument();
    });

    it('should generate correct GitHub issue URL', () => {
      renderWithRouter(<DiagnosticErrorScreen errorCode="UNKNOWN" />);

      const link = screen.getByText(uploadEN.diagnostic.reportIssue);
      expect(link).toHaveAttribute('href', expect.stringContaining('github.com'));
      expect(link).toHaveAttribute('href', expect.stringContaining('UNKNOWN'));
      expect(link).toHaveAttribute('href', expect.stringContaining('issues/new'));
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    });
  });

  describe('Error code display', () => {
    it('should display error code badge', () => {
      renderWithRouter(<DiagnosticErrorScreen errorCode="CORRUPTED_ZIP" />);

      expect(screen.getByText('CORRUPTED_ZIP')).toBeInTheDocument();
      expect(screen.getByText(uploadEN.diagnostic.errorCode + ':')).toBeInTheDocument();
    });

    it('keeps the error code left-to-right, since it sits beside RTL text in other locales', () => {
      renderWithRouter(<DiagnosticErrorScreen errorCode="HTML_FORMAT" />);

      expect(screen.getByText('HTML_FORMAT')).toHaveAttribute('dir', 'ltr');
    });

    it('should display copy button', () => {
      renderWithRouter(<DiagnosticErrorScreen errorCode="WORKER_TIMEOUT" />);

      const copyButton = screen.getByLabelText(uploadEN.diagnostic.copyDetails);
      expect(copyButton).toBeInTheDocument();
    });

    it('should copy error details to clipboard', async () => {
      const mockClipboard = { writeText: vi.fn().mockResolvedValue(undefined) };
      Object.assign(navigator, { clipboard: mockClipboard });

      renderWithRouter(<DiagnosticErrorScreen errorCode="WORKER_TIMEOUT" />);

      const copyButton = screen.getByLabelText(uploadEN.diagnostic.copyDetails);
      await fireEvent.click(copyButton);

      expect(mockClipboard.writeText).toHaveBeenCalledWith(
        expect.stringContaining('WORKER_TIMEOUT')
      );
      expect(mockClipboard.writeText).toHaveBeenCalledWith(
        expect.stringContaining('Processing Timeout')
      );
    });
  });

  describe('new error codes render correctly', () => {
    const newErrorCodes: DiagnosticErrorCode[] = [
      'CORRUPTED_ZIP',
      'ZIP_ENCRYPTED',
      'EMPTY_FILE',
      'FILE_TOO_LARGE',
      'JSON_PARSE_ERROR',
      'INVALID_DATA_STRUCTURE',
      'WORKER_TIMEOUT',
      'WORKER_INIT_ERROR',
      'WORKER_CRASHED',
      'INDEXEDDB_ERROR',
      'QUOTA_EXCEEDED',
      'IDB_NOT_SUPPORTED',
      'IDB_PERMISSION_DENIED',
      'UPLOAD_CANCELLED',
      'CRYPTO_NOT_AVAILABLE',
      'NETWORK_ERROR',
    ];

    it.each(newErrorCodes)('should render %s error with all elements', errorCode => {
      const { container } = renderWithRouter(
        <DiagnosticErrorScreen
          errorCode={errorCode}
          onTryAgain={mockOnTryAgain}
          onOpenWizard={mockOnOpenWizard}
        />
      );

      expect(container).toBeInTheDocument();
      // Should have error code displayed
      expect(screen.getByText(errorCode)).toBeInTheDocument();
      // Should have copy button
      expect(screen.getByLabelText(uploadEN.diagnostic.copyDetails)).toBeInTheDocument();
      // Should have how to fix section
      expect(screen.getByText(uploadEN.diagnostic.howToFix)).toBeInTheDocument();
    });
  });
});

// The error code is what a reader copies into a bug report; it sits on --muted, where
// --muted-foreground measures 4.32:1 in light. Classes are read off the render.
describe('DiagnosticErrorScreen error code legibility', () => {
  for (const theme of ['light', 'dark'] as const) {
    it(`${theme}: the code clears WCAG AA on its own fill`, () => {
      const { container } = renderWithRouter(<DiagnosticErrorScreen errorCode="NOT_ZIP" />);
      const code = container.querySelector('code');
      expect(code).not.toBeNull();
      expect(paintedContrast(code!.className, theme)).toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
    });
  }
});
