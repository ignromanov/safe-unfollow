import { fireEvent, renderWithRouter, screen, within } from '@/__tests__/test-utils';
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
    diagnosticErrorRetry: vi.fn(),
    linkClick: vi.fn(),
  },
}));

import { analytics } from '@/lib/analytics';
import { UploadZone, type UploadZoneProps } from '@/components/UploadZone';
import type { ExportRequestFlow } from '@/hooks/useExportRequest';
import { POINTER_ONLY, TOUCH_ONLY } from '@/components/guide/ExportPath';

const idle: ExportRequestFlow = {
  isAsking: false,
  block: 'none',
  calls: 0,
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

  it('shows the one-line note above the drop zone', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} />);

    expect(screen.getByText(uploadEN.zone.jsonShort)).toBeInTheDocument();
  });

  it('asks nothing before the file is chosen', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} />);

    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
  });

  it('puts the steps beside the upload on desktop and under it on a phone', () => {
    // One component, two mount points: the hidden one is display:none, so it is out of the
    // accessibility tree rather than duplicated in it.
    renderWithRouter(<Zone />);

    // Step 2 is drawn as segments; its first one stands for the whole list.
    expect(screen.getAllByText(wizardEN.guide.steps.createExport.split(' › ')[0])).toHaveLength(2);
  });

  // Lumen, 2026-12-21: the guide's step 3 now shows Date range › All time itself.
  it('carries no separate common-error card beside the guide', () => {
    renderWithRouter(<Zone onUploadStart={mockOnUploadStart} onOpenWizard={mockOnOpenWizard} />);

    expect(screen.queryByText(/most common error/i)).toBeNull();
    expect(screen.queryByText(/learn how to fix/i)).toBeNull();
  });

  it('tells a mouse to click and a finger to tap, chosen by CSS on the prerendered zone', () => {
    renderWithRouter(<Zone />);

    expect(screen.getByText(uploadEN.zone.orBrowse)).toHaveClass(POINTER_ONLY);
    expect(screen.getByText(uploadEN.zone.tapToSelect)).toHaveClass(TOUCH_ONLY);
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

  it('shows the error again when a second file fails too', async () => {
    const parseWarnings = [
      { code: 'NO_DATA_FILES', message: 'No files', severity: 'error' as const },
    ];
    const { title } = uploadEN.diagnostic.errors.NO_DATA_FILES;
    const { rerender } = renderWithRouter(<Zone parseWarnings={parseWarnings} />);
    await userEvent.click(screen.getByRole('button', { name: uploadEN.diagnostic.tryAgain }));
    expect(screen.queryByText(title)).toBeNull();

    rerender(<Zone parseWarnings={[]} isProcessing />);
    rerender(<Zone parseWarnings={[...parseWarnings]} />);
    expect(screen.getByText(title)).toBeInTheDocument();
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

    await userEvent.click(
      screen.getAllByRole('link', { name: new RegExp(wizardEN.guide.openMeta) })[0]!
    );

    expect(onMetaLink).toHaveBeenCalledTimes(1);
  });

  describe('with the waiting block on the page', () => {
    const returnedFlow: ExportRequestFlow = { ...idle, block: 'returned' };
    const files = () => document.querySelectorAll<HTMLInputElement>('input[type="file"]');
    const blockOf = (title: string) => screen.getByText(title).closest('section')!;
    const zip = new File(['PK'], 'instagram.zip', { type: 'application/zip' });

    it.each([
      ['idle', idle, false],
      ['waiting', waiting, false],
      ['returned', returnedFlow, false],
      ['waiting while a file is read', waiting, true],
    ] as const)('has exactly one file input: %s', (_, request, isProcessing) => {
      renderWithRouter(<Zone request={request} isProcessing={isProcessing} onCancel={vi.fn()} />);
      expect(files()).toHaveLength(1);
    });

    it.each([
      ['waiting', waiting, uploadEN.request.title, uploadEN.request.upload, false],
      [
        'returned',
        returnedFlow,
        uploadEN.request.titleReturned,
        uploadEN.request.uploadReturned,
        true,
      ],
    ] as const)(
      '%s: the upload button in the block is the file picker, and the drop area is gone',
      (_, request, title, name, isFilled) => {
        renderWithRouter(<Zone request={request} />);

        const label = screen.getByText(name).closest('label')!;
        expect(label).toHaveAttribute('for', files()[0]!.id);
        expect(blockOf(title)).toContainElement(label);
        expect(label.classList.contains('bg-primary')).toBe(isFilled);
        expect(screen.queryByText(uploadEN.zone.dropHere)).toBeNull();
      }
    );

    it('counts a file picked from the block once and hands it over', () => {
      const onUploadStart = vi.fn();
      renderWithRouter(<Zone request={waiting} onUploadStart={onUploadStart} />);

      fireEvent.change(files()[0]!, { target: { files: [zip] } });

      expect(analytics.uploadClick).toHaveBeenCalledTimes(1);
      expect(onUploadStart).toHaveBeenCalledExactlyOnceWith(zip);
    });

    it('stays while a file is read: Pip, the title and the button turned progress, then Cancel', async () => {
      const onCancel = vi.fn();
      renderWithRouter(<Zone request={waiting} isProcessing onCancel={onCancel} />);

      const block = blockOf(uploadEN.request.title);
      const busy = block.querySelector('label[aria-busy="true"]');
      expect(busy).toHaveTextContent(uploadEN.zone.processing);
      expect(block).toContainElement(
        screen.getByRole('button', { name: uploadEN.zone.cancelUpload })
      );
      expect(screen.getAllByRole('button', { name: uploadEN.zone.cancelUpload })).toHaveLength(1);
      // The steps and the other actions fold away: the one thing happening is the read.
      expect(screen.queryByRole('button', { name: uploadEN.request.sendLink })).toBeNull();
      expect(within(block).queryAllByRole('listitem')).toHaveLength(0);

      await userEvent.click(screen.getByRole('button', { name: uploadEN.zone.cancelUpload }));
      expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it('moves focus to Cancel when a read starts, and back to the file control after Cancel', async () => {
      const onCancel = vi.fn();
      const { rerender } = renderWithRouter(<Zone request={waiting} onCancel={onCancel} />);
      files()[0]!.focus();

      rerender(<Zone request={waiting} isProcessing onCancel={onCancel} />);
      const cancel = screen.getByRole('button', { name: uploadEN.zone.cancelUpload });
      expect(cancel).toHaveFocus();

      await userEvent.click(cancel);
      rerender(<Zone request={waiting} onCancel={onCancel} />);
      expect(files()[0]).toHaveFocus();
    });

    // A remount is a new ad request with no navigation, which AdSense counts as a refresh.
    it('keeps the paid slot mounted through a read, its end, and the block going away', () => {
      const { container, rerender } = renderWithRouter(<Zone request={waiting} />);
      const slot = container.querySelector(PAID_SLOT);
      expect(slot).not.toBeNull();

      rerender(<Zone request={waiting} isProcessing onCancel={vi.fn()} />);
      expect(container.querySelector(PAID_SLOT)).toBe(slot);
      rerender(<Zone request={{ ...waiting, calls: 1 }} />);
      expect(container.querySelector(PAID_SLOT)).toBe(slot);
      rerender(<Zone request={idle} />);
      expect(container.querySelector(PAID_SLOT)).toBe(slot);
    });

    it('keeps the paid slot after the block and its Cancel', () => {
      const { container } = renderWithRouter(
        <Zone request={waiting} isProcessing onCancel={vi.fn()} />
      );
      const cancel = screen.getByRole('button', { name: uploadEN.zone.cancelUpload });
      const slot = container.querySelector(PAID_SLOT)!;
      expect(cancel.compareDocumentPosition(slot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('drops the request guide and its not-sure link from the phone column', () => {
      renderWithRouter(<Zone request={waiting} onOpenWizard={vi.fn()} />);

      // One mount point left: the desktop column.
      expect(screen.getAllByRole('heading', { level: 2, name: wizardEN.entry.title })).toHaveLength(
        1
      );
      expect(screen.queryByText(uploadEN.zone.notSureLink)).toBeNull();
    });

    it('keeps the file privacy line under the block', () => {
      renderWithRouter(<Zone request={waiting} />);
      expect(screen.getByText(uploadEN.zone.privacyMicro)).toBeInTheDocument();
    });
  });

  describe('dropping a file anywhere on the page', () => {
    const zip = new File(['PK'], 'instagram.zip', { type: 'application/zip' });
    const drag = (
      type: 'dragEnter' | 'dragOver' | 'dragLeave' | 'drop',
      types: string[],
      files: File[] = []
    ) => fireEvent[type](window, { dataTransfer: { types, files } });
    const overlay = () => document.querySelector('[data-page-drop-overlay]');

    it('opens while a file is dragged over the page with the block on it, and reads the drop', () => {
      const onUploadStart = vi.fn();
      renderWithRouter(<Zone request={waiting} onUploadStart={onUploadStart} />);

      drag('dragEnter', ['Files']);
      expect(overlay()).toHaveTextContent(uploadEN.zone.dropHere);
      expect(overlay()).toHaveTextContent(uploadEN.zone.privacyMicro);
      expect(overlay()).toHaveAttribute('aria-hidden', 'true');

      drag('drop', ['Files'], [zip]);
      expect(onUploadStart).toHaveBeenCalledExactlyOnceWith(zip);
      expect(overlay()).toBeNull();
    });

    it('closes when the drag leaves the window', () => {
      renderWithRouter(<Zone request={waiting} />);
      drag('dragEnter', ['Files']);
      drag('dragLeave', ['Files']);
      expect(overlay()).toBeNull();
    });

    // Lumen, 2026-12-21: a parse must not start hidden behind the guide or the question.
    it.each([
      ['the guide is open', { isGuideOpen: true }],
      ['the question is open', { request: { ...waiting, isAsking: true } }],
    ] as const)('ignores a dropped file while %s', (_, props) => {
      const onUploadStart = vi.fn();
      renderWithRouter(<Zone request={waiting} onUploadStart={onUploadStart} {...props} />);
      drag('dragEnter', ['Files']);
      expect(overlay()).toBeNull();
      drag('drop', ['Files'], [zip]);
      expect(onUploadStart).not.toHaveBeenCalled();
    });

    it('ignores text or a link dragged across the page', () => {
      renderWithRouter(<Zone request={waiting} />);
      drag('dragEnter', ['text/plain', 'text/uri-list']);
      expect(overlay()).toBeNull();
    });

    it.each([
      ['the drop area is on the page', idle, false],
      ['a file is already being read', waiting, true],
    ] as const)('stays off when %s', (_, request, isProcessing) => {
      renderWithRouter(<Zone request={request} isProcessing={isProcessing} onCancel={vi.fn()} />);
      drag('dragEnter', ['Files']);
      expect(overlay()).toBeNull();
    });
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
