import { fireEvent, renderWithRouter, screen } from '@/__tests__/test-utils';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import uploadEN from '@/locales/en/upload.json';
import wizardEN from '@/locales/en/wizard.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

// Two namespaces, one mock: UploadZone reads `upload`, the guide block it
// renders reads `wizard`, and createI18nMock ignores the namespace argument
// entirely — a single bundle would make every guide string resolve to its own
// key. `upload` is spread last so no assertion in this file changes meaning;
// the two bundles share no top-level key today.
vi.mock('react-i18next', () => createI18nMock({ ...wizardEN, ...uploadEN }));

// Mock analytics (V9: uploadDrop/filePickerCancel removed)
vi.mock('@/lib/analytics', () => ({
  analytics: {
    uploadClick: vi.fn(),
    diagnosticErrorView: vi.fn(),
    linkClick: vi.fn(),
  },
}));

import { analytics } from '@/lib/analytics';
import { UploadZone, type UploadZoneProps } from '@/components/UploadZone';
import type { ExportRequestFlow } from '@/hooks/useExportRequest';

const idle: ExportRequestFlow = {
  isAsking: false,
  block: 'none',
  ask: vi.fn(),
  dismissQuestion: vi.fn(),
  confirm: vi.fn(),
  showWaiting: vi.fn(),
  hide: vi.fn(),
};
const waiting: ExportRequestFlow = { ...idle, block: 'waiting' };

function Zone(props: Partial<UploadZoneProps>) {
  return (
    <UploadZone
      onUploadStart={vi.fn()}
      request={idle}
      onMetaLink={vi.fn()}
      onShowSteps={vi.fn()}
      {...props}
    />
  );
}

describe('UploadZone', () => {
  const mockOnUploadStart = vi.fn();
  const mockOnBack = vi.fn();
  const mockOnOpenWizard = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
    // The paid slot renders only when its unit is configured; these tests are
    // about where it sits, so they configure it.
    vi.stubEnv('VITE_ADSENSE_CLIENT', 'ca-pub-test');
    vi.stubEnv('VITE_ADSENSE_SLOT_UPLOAD', '444');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const PAID_SLOT = '[data-upload-ad-reserve]';

  it('should render without crashing', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} />);

    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
  });

  it('should display upload title and description', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} />);

    // Title from translations: zone.title
    expect(screen.getByText(uploadEN.zone.title)).toBeInTheDocument();
    // Description from translations: zone.description
    expect(screen.getByText(uploadEN.zone.description)).toBeInTheDocument();
  });

  it('should have drag and drop area with file input', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} />);

    // File input should exist and accept .zip files
    const fileInput = document.querySelector('input[type="file"]');
    expect(fileInput).toBeInTheDocument();
    expect(fileInput).toHaveAttribute('accept', '.zip');
  });

  it('should display drop here prompt', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} />);

    // zone.dropHere translation
    expect(screen.getByText(uploadEN.zone.dropHere)).toBeInTheDocument();
    // zone.orBrowse translation
    expect(screen.getByText(uploadEN.zone.orBrowse)).toBeInTheDocument();
  });

  it('should display JSON format reminder inline text', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} />);

    // zone.jsonShort is shown as inline muted text (not a badge)
    expect(screen.getByText(uploadEN.zone.jsonShort)).toBeInTheDocument();
  });

  it('asks nothing before the file is chosen', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} />);

    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
  });

  it('names both formats in the pre-upload warning', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} />);

    // The short line is the only pre-upload format warning on mobile, so it has
    // to carry the contrast rather than just the required value: HTML is what
    // Instagram's dialog hands you by default and 48% of failed uploads are it.
    const warning = screen.getByText(uploadEN.zone.jsonShort);
    expect(warning).toHaveTextContent(/JSON/);
    expect(warning).toHaveTextContent(/HTML/);
  });

  it('puts the guide beside the upload, where the checklist duplicated it', () => {
    // The desktop sidebar used to carry a four-row checklist naming what to
    // pick in Instagram's dialog — the same rows RecipeCard renders inside
    // the guide block, one screen apart. Direction A (operator) replaces it
    // with the guide block itself, so the same component is mounted twice:
    // once for mobile flow, once as the desktop column. Only one is displayed
    // at any width, and `hidden` is display:none, so the other is out of the
    // accessibility tree rather than duplicated in it.
    //
    // ⚠️ `upload.checklist.*` is orphaned by this and deliberately not
    // deleted: `checklist.format` is one of the strings that tells readers to
    // pick JSON, which is a copy decision (lumen-cro), not a cleanup.
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} />);

    expect(screen.queryByText(uploadEN.checklist.title)).toBeNull();
    expect(screen.getAllByText(wizardEN.entry.recipe.title)).toHaveLength(2);
  });

  it('should display common error hint section', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} onOpenWizard={mockOnOpenWizard} />);

    // errors.commonTitle translation
    expect(screen.getByText(uploadEN.errors.commonTitle)).toBeInTheDocument();
  });

  it('should show processing state when isProcessing is true', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} isProcessing={true} />);

    // zone.processing translation
    expect(screen.getByText(uploadEN.zone.processing)).toBeInTheDocument();
    // zone.processingHint translation
    expect(screen.getByText(uploadEN.zone.processingHint)).toBeInTheDocument();
  });

  it('should disable file input when processing', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} isProcessing={true} />);

    const fileInput = document.querySelector('input[type="file"]');
    expect(fileInput).toBeDisabled();
  });

  it('should show a cancel button while processing and call onCancel on click', () => {
    // The file input is disabled while processing, so without this button a
    // stuck parse (dead worker, refresh mid-parse) leaves the user no way out.
    const mockOnCancel = vi.fn();
    renderWithRouter(
      <Zone onUploadStart={mockOnUploadStart} isProcessing={true} onCancel={mockOnCancel} />
    );

    const cancelButton = screen.getByRole('button', { name: uploadEN.zone.cancelUpload });
    fireEvent.click(cancelButton);

    expect(mockOnCancel).toHaveBeenCalledTimes(1);
  });

  it('should not show the cancel button when idle', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} onCancel={vi.fn()} />);

    expect(
      screen.queryByRole('button', { name: uploadEN.zone.cancelUpload })
    ).not.toBeInTheDocument();
  });

  it('should call onUploadStart and track analytics when file is selected via input', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} />);

    const file = new File(['test'], 'test.zip', { type: 'application/zip' });
    const fileInput = document.querySelector('input[type="file"]');

    fireEvent.change(fileInput!, { target: { files: [file] } });

    expect(mockOnUploadStart).toHaveBeenCalledWith(file);
    expect(analytics.uploadClick).toHaveBeenCalled();
  });

  it('should call onUploadStart when zip file is dropped', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} />);

    const file = new File(['test'], 'data.zip', { type: 'application/zip' });
    const dropZone = document.querySelector('[class*="border-dashed"]');

    fireEvent.drop(dropZone!, {
      dataTransfer: { files: [file] },
    });

    expect(mockOnUploadStart).toHaveBeenCalledWith(file);
  });

  // A drop used to be filtered here by `name.endsWith('.zip')`, and a file that
  // failed it was discarded with no screen and no event. Safari unzips a
  // download by default, so the reader holding `followers_1.html` is the likely
  // one to drop it. The upload flow already answers a non-ZIP with the NOT_ZIP
  // screen and `upload_error_not_zip` (`isValidZipFile`), so the drop hands
  // every file over, as the file picker always has.
  it('hands a dropped non-zip file to the upload flow, which answers NOT_ZIP', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} />);

    const file = new File(['<html></html>'], 'followers_1.html', { type: 'text/html' });
    const dropZone = document.querySelector('[class*="border-dashed"]');

    fireEvent.drop(dropZone!, {
      dataTransfer: { files: [file] },
    });

    expect(mockOnUploadStart).toHaveBeenCalledWith(file);
  });

  it('hands over a zip whose extension is upper case', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} />);

    const file = new File(['test'], 'INSTAGRAM.ZIP', { type: 'application/zip' });
    const dropZone = document.querySelector('[class*="border-dashed"]');

    fireEvent.drop(dropZone!, {
      dataTransfer: { files: [file] },
    });

    expect(mockOnUploadStart).toHaveBeenCalledWith(file);
  });

  it('does nothing for a drop that carries no file', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} />);

    const dropZone = document.querySelector('[class*="border-dashed"]');

    fireEvent.drop(dropZone!, {
      dataTransfer: { files: [] },
    });

    expect(mockOnUploadStart).not.toHaveBeenCalled();
  });

  it('should render learn fix button when onOpenWizard is provided', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} onOpenWizard={mockOnOpenWizard} />);

    // errors.learnFix translation
    const learnButton = screen.getByText(uploadEN.errors.learnFix);
    expect(learnButton).toBeInTheDocument();

    fireEvent.click(learnButton);
    expect(mockOnOpenWizard).toHaveBeenCalledTimes(1);
  });

  it('should have accessible file input with aria-label', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} />);

    const fileInput = document.querySelector('input[type="file"]');
    // zone.ariaLabel translation
    expect(fileInput).toHaveAttribute('aria-label', uploadEN.zone.ariaLabel);
  });

  // V8: drag enter/leave analytics tests removed - events no longer tracked

  it('should show screen reader announcement when processing', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} isProcessing={true} />);

    const srAnnouncement = screen.getByRole('status');
    expect(srAnnouncement).toBeInTheDocument();
    expect(srAnnouncement).toHaveClass('sr-only');
  });

  it('should show diagnostic screen when there are critical errors', () => {
    const parseWarnings = [
      { severity: 'error' as const, code: 'TEST_ERROR', message: 'Test error' },
    ];

    renderWithRouter(
      <Zone
        onUploadStart={mockOnUploadStart}
        parseWarnings={parseWarnings}
        onOpenWizard={mockOnOpenWizard}
        onBack={mockOnBack}
      />
    );

    // When there is a critical error, the diagnostic screen is shown
    // The main upload title should not be visible
    expect(screen.queryByText(uploadEN.zone.title)).not.toBeInTheDocument();
    // Analytics should track the diagnostic error view
    expect(analytics.diagnosticErrorView).toHaveBeenCalled();
  });

  it('places the paid slot after the drop zone, not against it', () => {
    const { container } = renderWithRouter(<Zone onUploadStart={vi.fn()} />);

    const block = container.querySelector(PAID_SLOT) as HTMLElement;
    const input = container.querySelector('input[type="file"]') as HTMLElement;
    expect(block).not.toBeNull();
    // The drop zone is an interaction target; an offer butted against it invites
    // accidental clicks.
    expect(input.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Operator ruling 2026-10-21: the AdSense unit replaces the NordVPN block
  // (0 conversions on 509 clicks). A sponsored link here means it came back.
  it('carries the ad unit and no affiliate link in the paid position', () => {
    const { container } = renderWithRouter(<Zone onUploadStart={vi.fn()} />);

    expect(container.querySelector(`${PAID_SLOT} [data-ad-name="upload"]`)).not.toBeNull();
    expect(container.querySelector('a[rel~="sponsored"]')).toBeNull();
  });

  it('shows no paid slot on the diagnostic error screen', () => {
    const { container } = renderWithRouter(
      <Zone
        onUploadStart={vi.fn()}
        parseWarnings={[{ code: 'NOT_ZIP', message: 'nope', severity: 'error', fix: 'x' }]}
      />
    );

    // Positive proof the error screen actually rendered — without this, the
    // assertion below would also pass if UploadZone rendered nothing at all.
    expect(analytics.diagnosticErrorView).toHaveBeenCalled();
    expect(container.querySelector(PAID_SLOT)).toBeNull();
  });

  it('keeps the paid block above the loading tips, which mount all at once', () => {
    const { container } = renderWithRouter(<Zone onUploadStart={vi.fn()} isProcessing={true} />);

    // LoadingTips returns null until a parse starts, so the whole list arrives
    // in one frame and everything after it moves down by its full height. The
    // offer must not be in that set — on a 390px viewport the shift was enough
    // to push it off the screen entirely.
    const block = container.querySelector(PAID_SLOT) as HTMLElement;
    const firstTip = screen.getByText(uploadEN.loadingTips.localProcessing.title);
    expect(block).not.toBeNull();
    expect(block.compareDocumentPosition(firstTip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('hands the Meta link over to the page', async () => {
    const onMetaLink = vi.fn();
    renderWithRouter(<Zone onMetaLink={onMetaLink} />);

    await userEvent.click(screen.getAllByRole('link', { name: /accounts center/i })[0]!);

    expect(onMetaLink).toHaveBeenCalledTimes(1);
  });

  it('puts the waiting block above the file picker, which keeps working', () => {
    renderWithRouter(<Zone request={waiting} />);

    const input = document.querySelector('input[type="file"]')!;
    expect(input).toBeEnabled();
    expect(
      screen.getByText(uploadEN.request.title).compareDocumentPosition(input) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('opens the file picker from the waiting block', async () => {
    renderWithRouter(<Zone request={waiting} />);
    const opened = vi.spyOn(
      document.querySelector<HTMLInputElement>('input[type="file"]')!,
      'click'
    );

    await userEvent.click(screen.getByRole('button', { name: uploadEN.request.upload }));

    expect(opened).toHaveBeenCalledTimes(1);
  });

  it('hides the waiting block while a file is read', () => {
    renderWithRouter(<Zone request={waiting} isProcessing />);

    expect(screen.queryByText(uploadEN.request.title)).toBeNull();
  });

  it('keeps the paid block above the guide', () => {
    // The order is the decision: drop zone -> offer -> guide. Putting the
    // guide above the offer was proposed and ruled against by the operator
    // (2026-08-25) — this is the page's only revenue surface. DOM order is
    // also the only part of that ruling anything here can check: jsdom
    // performs no layout, so the fold position is unmeasurable in this repo.
    const { container } = renderWithRouter(<Zone onUploadStart={vi.fn()} />);

    const block = container.querySelector(PAID_SLOT) as HTMLElement;
    // The first of the two mount points: the mobile flow, which is what the
    // ruling was about. The second is the desktop column, which sits beside
    // the drop zone rather than under the offer.
    const guide = screen.getAllByRole('heading', { level: 2, name: wizardEN.entry.title })[0]!;
    expect(block).not.toBeNull();
    expect(block.compareDocumentPosition(guide) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
