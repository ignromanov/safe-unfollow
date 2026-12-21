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
import { FRESH_ONLY, RETURNED_ONLY } from '@/components/upload/UploadPanel';

const idle: ExportRequestFlow = {
  isAsking: false,
  block: 'none',
  calls: 0,
  ask: vi.fn(),
  dismissQuestion: vi.fn(),
  confirm: vi.fn(),
  showWaiting: vi.fn(),
  isResolved: true,
};
const waiting: ExportRequestFlow = { ...idle, block: 'waiting' };
const returnedFlow: ExportRequestFlow = { ...idle, block: 'returned' };
// The prerendered pass and the first client render: storage not read yet.
const unresolved: ExportRequestFlow = { ...idle, isResolved: false };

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
  const PAID_SLOT = '[data-upload-ad-reserve]';
  const { zone, panel, request } = uploadEN;
  const zip = new File(['PK'], 'instagram.zip', { type: 'application/zip' });
  const files = () => document.querySelectorAll<HTMLInputElement>('input[type="file"]');
  const panelOf = (title: string) => screen.getByText(title).closest('section')!;
  const follows = (a: Node, b: Node) =>
    Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  const gate = (cls: string) => `[class~="${cls}"]`;
  const RETURNED_GATE = gate(RETURNED_ONLY.split(' ')[1]!);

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

  it('keeps the page heading and its description above the panel', () => {
    renderWithRouter(<Zone />);
    expect(screen.getByRole('heading', { level: 1, name: zone.title })).toBeInTheDocument();
    expect(screen.getByText(zone.description)).toBeInTheDocument();
  });

  // Lumen, 2026-12-21: panel.note carries the "do not unzip" instruction that zone.jsonShort did.
  it('says to upload the ZIP as it is, inside the panel, with no separate note above it', () => {
    renderWithRouter(<Zone />);
    expect(panelOf(panel.title)).toContainElement(screen.getByText(panel.note));
    expect(screen.getAllByText(/follower lists inside/i)).toEqual([screen.getByText(panel.note)]);
  });

  it('asks nothing before the file is chosen', () => {
    renderWithRouter(<Zone />);
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('carries no separate common-error card, no dashed drop area and no parse tips', () => {
    const { container } = renderWithRouter(<Zone isProcessing onCancel={vi.fn()} />);
    expect(screen.queryByText(/most common error/i)).toBeNull();
    expect(container.querySelector('[class*="border-dashed"]')).toBeNull();
    expect(screen.queryByText(/quick privacy tip/i)).toBeNull();
  });

  it.each([
    ['before storage is read', unresolved],
    ['with nothing on file', idle],
    ['while Instagram prepares the file', waiting],
    ['for a returner', returnedFlow],
  ] as const)('has exactly one file input %s, and it sits in the panel', (_, flow) => {
    renderWithRouter(<Zone request={flow} />);
    expect(files()).toHaveLength(1);
    const label = document.querySelector(`label[for="${files()[0]!.id}"]`)!;
    expect(label.closest('section')).not.toBeNull();
  });

  it('has one file input while a file is read too', () => {
    renderWithRouter(<Zone request={waiting} isProcessing onCancel={vi.fn()} />);
    expect(files()).toHaveLength(1);
  });

  it('fresh: the button says upload on a phone and upload-or-drop with a mouse, chosen by CSS', () => {
    renderWithRouter(<Zone />);
    const label = screen.getByText(panel.button).closest('label')!;
    expect(label).toHaveAttribute('for', files()[0]!.id);
    expect(label).toHaveClass('bg-primary');
    expect(screen.getByText(panel.button)).toHaveClass(TOUCH_ONLY);
    expect(screen.getByText(panel.buttonPointer)).toHaveClass(POINTER_ONLY);
    expect(label).toContainElement(screen.getByText(panel.buttonPointer));
  });

  it.each([
    ['waiting', waiting, request.title, request.upload, false],
    ['returned', returnedFlow, request.titleReturned, request.uploadReturned, true],
  ] as const)('%s: the panel button names the step', (_, flow, title, name, isFilled) => {
    renderWithRouter(<Zone request={flow} />);
    const label = screen.getByText(name).closest('label')!;
    expect(panelOf(title)).toContainElement(label);
    expect(label.classList.contains('bg-primary')).toBe(isFilled);
    expect(screen.queryByText(panel.button)).toBeNull();
  });

  // The prerendered HTML carries both labels; the mark the head script sets picks one.
  it('before storage is read, the button carries the fresh and the returned label behind gates', () => {
    renderWithRouter(<Zone request={unresolved} />);
    const label = document.querySelector(`label[for="${files()[0]!.id}"]`)!;
    expect(screen.getByText(panel.button).closest(gate(FRESH_ONLY))).not.toBeNull();
    expect(screen.getByText(request.uploadReturned).closest(RETURNED_GATE)).not.toBeNull();
    expect(label).toContainElement(screen.getByText(request.uploadReturned));
    expect(label).toHaveClass('bg-primary');
  });

  it('"No ZIP yet?" opens the guide', async () => {
    const onOpenWizard = vi.fn();
    renderWithRouter(<Zone onOpenWizard={onOpenWizard} />);
    await userEvent.click(screen.getByRole('button', { name: panel.noFile }));
    expect(onOpenWizard).toHaveBeenCalledTimes(1);
  });

  it('counts a file picked from the panel once and hands it over', () => {
    const onUploadStart = vi.fn();
    renderWithRouter(<Zone onUploadStart={onUploadStart} />);
    fireEvent.change(files()[0]!, { target: { files: [zip] } });
    expect(analytics.uploadClick).toHaveBeenCalledTimes(1);
    expect(onUploadStart).toHaveBeenCalledExactlyOnceWith(zip);
  });

  it('names the file input for a screen reader', () => {
    renderWithRouter(<Zone />);
    expect(files()[0]).toHaveAttribute('aria-label', zone.ariaLabel);
  });

  it.each([
    ['fresh', idle, panel.title],
    ['waiting', waiting, request.title],
  ] as const)(
    '%s, while a file is read: the panel stays, its button shows the read, then Cancel',
    async (_, flow, title) => {
      const onCancel = vi.fn();
      renderWithRouter(<Zone request={flow} isProcessing onCancel={onCancel} />);

      const card = panelOf(title);
      expect(card.querySelector('label[aria-busy="true"]')).toHaveTextContent(zone.processing);
      expect(files()[0]).toBeDisabled();
      const cancel = screen.getByRole('button', { name: zone.cancelUpload });
      expect(card).toContainElement(cancel);
      expect(screen.getAllByRole('button', { name: zone.cancelUpload })).toHaveLength(1);
      expect(within(card).queryAllByRole('listitem')).toHaveLength(0);
      expect(screen.queryByRole('button', { name: panel.noFile })).toBeNull();

      await userEvent.click(cancel);
      expect(onCancel).toHaveBeenCalledTimes(1);
    }
  );

  it('shows no Cancel while idle', () => {
    renderWithRouter(<Zone onCancel={vi.fn()} />);
    expect(screen.queryByRole('button', { name: zone.cancelUpload })).toBeNull();
  });

  it('announces a read to a screen reader', () => {
    renderWithRouter(<Zone isProcessing />);
    expect(screen.getByRole('status')).toHaveClass('sr-only');
  });

  it('moves focus to Cancel when a read starts, and back to the file control after Cancel', async () => {
    const onCancel = vi.fn();
    const { rerender } = renderWithRouter(<Zone onCancel={onCancel} />);
    files()[0]!.focus();

    rerender(<Zone isProcessing onCancel={onCancel} />);
    const cancel = screen.getByRole('button', { name: zone.cancelUpload });
    expect(cancel).toHaveFocus();

    await userEvent.click(cancel);
    rerender(<Zone onCancel={onCancel} />);
    expect(files()[0]).toHaveFocus();
  });

  it('shows the diagnostic screen for a critical error, without the page heading', () => {
    renderWithRouter(
      <Zone parseWarnings={[{ severity: 'error', code: 'TEST_ERROR', message: 'Test error' }]} />
    );
    expect(screen.queryByText(zone.title)).toBeNull();
    expect(analytics.diagnosticErrorView).toHaveBeenCalled();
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

  it('keeps the file privacy line under the panel', () => {
    renderWithRouter(<Zone request={waiting} />);
    expect(screen.getByText(zone.privacyMicro)).toBeInTheDocument();
  });

  describe('the paid slot', () => {
    it('follows the panel and its Cancel, never against the control', () => {
      const { container } = renderWithRouter(<Zone isProcessing onCancel={vi.fn()} />);
      const slot = container.querySelector(PAID_SLOT)!;
      expect(slot).not.toBeNull();
      expect(follows(files()[0]!, slot)).toBe(true);
      expect(follows(screen.getByRole('button', { name: zone.cancelUpload }), slot)).toBe(true);
    });

    // Operator ruling 2026-10-21: the AdSense unit replaced the NordVPN block.
    it('carries the ad unit and no affiliate link', () => {
      const { container } = renderWithRouter(<Zone />);
      expect(container.querySelector(`${PAID_SLOT} [data-ad-name="upload"]`)).not.toBeNull();
      expect(container.querySelector('a[rel~="sponsored"]')).toBeNull();
    });

    it('is not on the diagnostic error screen', () => {
      const { container } = renderWithRouter(
        <Zone parseWarnings={[{ code: 'NOT_ZIP', message: 'nope', severity: 'error', fix: 'x' }]} />
      );
      expect(analytics.diagnosticErrorView).toHaveBeenCalled();
      expect(container.querySelector(PAID_SLOT)).toBeNull();
    });

    // A remount is a new ad request with no navigation, which AdSense counts as a refresh.
    it('stays mounted through storage being read, a request, a read, its end and a reset', () => {
      const { container, rerender } = renderWithRouter(<Zone request={unresolved} />);
      const slot = container.querySelector(PAID_SLOT);
      expect(slot).not.toBeNull();
      for (const props of [
        { request: returnedFlow },
        { request: { ...waiting, calls: 1 } },
        { request: { ...waiting, calls: 1 }, isProcessing: true, onCancel: vi.fn() },
        { request: { ...waiting, calls: 1 } },
        { request: idle },
      ]) {
        rerender(<Zone {...props} />);
        expect(container.querySelector(PAID_SLOT)).toBe(slot);
      }
    });

    // Operator ruling 2026-08-25: control, then offer, then guide.
    it('stays above the guide', () => {
      const { container } = renderWithRouter(<Zone />);
      const slot = container.querySelector(PAID_SLOT)!;
      const guide = screen.getAllByRole('heading', { level: 2, name: wizardEN.entry.title })[0]!;
      expect(follows(slot, guide)).toBe(true);
    });
  });

  describe('the guide to requesting the file', () => {
    const guides = () => screen.queryAllByRole('heading', { level: 2, name: wizardEN.entry.title });

    it('stands beside the panel on a computer and under it on a phone, with nothing on file', () => {
      renderWithRouter(<Zone />);
      expect(guides()).toHaveLength(2);
    });

    it('hands the Meta link over to the page', async () => {
      const onMetaLink = vi.fn();
      renderWithRouter(<Zone onMetaLink={onMetaLink} />);
      await userEvent.click(
        screen.getAllByRole('link', { name: new RegExp(wizardEN.guide.openMeta) })[0]!
      );
      expect(onMetaLink).toHaveBeenCalledTimes(1);
    });

    // Ignat, 2026-12-21: a reader who has asked already gets one column, the panel alone.
    it.each([
      ['waiting', waiting],
      ['returned', returnedFlow],
    ] as const)('is gone once the reader has asked (%s)', (_, flow) => {
      renderWithRouter(<Zone request={flow} />);
      expect(guides()).toHaveLength(0);
    });

    // Prerendered: both columns are in the HTML, and the head script's mark hides them.
    it('before storage is read, sits behind the gate the mark closes', () => {
      renderWithRouter(<Zone request={unresolved} />);
      expect(guides()).toHaveLength(2);
      for (const heading of guides()) expect(heading.closest(gate(FRESH_ONLY))).not.toBeNull();
    });
  });

  describe('dropping a file anywhere on the page', () => {
    const drag = (
      type: 'dragEnter' | 'dragOver' | 'dragLeave' | 'drop',
      types: string[],
      dropped: File[] = []
    ) => fireEvent[type](window, { dataTransfer: { types, files: dropped } });
    const overlay = () => document.querySelector('[data-page-drop-overlay]');

    it.each([
      ['with nothing on file', idle],
      ['while Instagram prepares the file', waiting],
      ['for a returner', returnedFlow],
    ] as const)('opens and reads the drop %s', (_, flow) => {
      const onUploadStart = vi.fn();
      renderWithRouter(<Zone request={flow} onUploadStart={onUploadStart} />);

      drag('dragEnter', ['Files']);
      expect(overlay()).toHaveTextContent(zone.dropHere);
      expect(overlay()).toHaveTextContent(zone.privacyMicro);
      expect(overlay()).toHaveAttribute('aria-hidden', 'true');

      drag('drop', ['Files'], [zip]);
      expect(onUploadStart).toHaveBeenCalledExactlyOnceWith(zip);
      expect(overlay()).toBeNull();
    });

    // Safari unzips a download by default, so the reader holding followers_1.html is the likely
    // one to drop it. The upload flow answers a non-ZIP with the NOT_ZIP screen and its event.
    it.each([
      ['a non-ZIP, which the flow answers with NOT_ZIP', new File(['<html>'], 'followers_1.html')],
      ['a ZIP with an upper-case extension', new File(['PK'], 'INSTAGRAM.ZIP')],
    ])('hands over %s', (_, file) => {
      const onUploadStart = vi.fn();
      renderWithRouter(<Zone onUploadStart={onUploadStart} />);
      drag('dragEnter', ['Files']);
      drag('drop', ['Files'], [file]);
      expect(onUploadStart).toHaveBeenCalledExactlyOnceWith(file);
    });

    it('does not count a drop as a pick', () => {
      renderWithRouter(<Zone />);
      drag('dragEnter', ['Files']);
      drag('drop', ['Files'], [zip]);
      expect(analytics.uploadClick).not.toHaveBeenCalled();
    });

    it('closes when the drag leaves the window', () => {
      renderWithRouter(<Zone />);
      drag('dragEnter', ['Files']);
      drag('dragLeave', ['Files']);
      expect(overlay()).toBeNull();
    });

    // Lumen, 2026-12-21: a parse must not start hidden behind the guide or the question.
    it.each([
      ['the guide is open', { isGuideOpen: true }],
      ['the question is open', { request: { ...idle, isAsking: true } }],
      ['a file is already being read', { isProcessing: true, onCancel: vi.fn() }],
    ] as const)('ignores a dropped file while %s', (_, props) => {
      const onUploadStart = vi.fn();
      renderWithRouter(<Zone onUploadStart={onUploadStart} {...props} />);
      drag('dragEnter', ['Files']);
      expect(overlay()).toBeNull();
      drag('drop', ['Files'], [zip]);
      expect(onUploadStart).not.toHaveBeenCalled();
    });

    it('ignores text or a link dragged across the page', () => {
      renderWithRouter(<Zone />);
      drag('dragEnter', ['text/plain', 'text/uri-list']);
      expect(overlay()).toBeNull();
    });
  });
});
