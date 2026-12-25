import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

/**
 * The page that a chunk-failure reload produced. The reader had clicked Export or "Full file",
 * and the modal never drew. This page reopens what they had asked for. Since v1.8 · 11 nothing
 * is built before a format is chosen, so there is no saved sample to carry across.
 */

vi.mock('react-i18next', () => createI18nMock(resultsEN));
vi.mock('@/hooks/useProExport');
vi.mock('@/lib/export/download', () => ({ downloadBlob: vi.fn() }));
const buildExport = vi.fn();
vi.mock('@/lib/stats/pro-events', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/stats/pro-events')>();
  return {
    ...actual,
    proTelemetry: { ...actual.proTelemetry, paywallView: vi.fn() },
  };
});
vi.mock('@/hooks/useExportWorker', () => ({ useExportWorker: () => ({ buildExport }) }));
vi.mock('@/lib/stats', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/stats')>();
  return {
    ...actual,
    analytics: {
      ...actual.analytics,
      exportTriggerViewable: vi.fn(),
      freeExportDownload: vi.fn(),
    },
  };
});
// Stubbed: the real modals pull in checkout and the worker. What is under test is that the
// controls open them, not what they draw. The Pro sheet is drawn by ProSheetMount (v1.8 · 06).
vi.mock('@/components/pro/ProSheet', () => ({
  ProSheet: ({ source, rowCount }: { source: string; rowCount?: number }) => (
    <div role="dialog">{`sheet ${source} ${String(rowCount)}`}</div>
  ),
}));
vi.mock('@/components/export/ExportDialog', () => ({
  ExportDialog: () => <div role="dialog">format dialog</div>,
}));

import { ResultsExportControls } from '@/components/export/ResultsExportControls';
import { ProSheetMount } from '@/components/pro/ProSheetMount';
import { resetProSheetOpener } from '@/lib/pro/pro-sheet-opener';
import { useProExport } from '@/hooks/useProExport';
import { downloadBlob } from '@/lib/export/download';
import { rememberExportModal, takeExportResume } from '@/lib/export/export-resume';
import { proTelemetry } from '@/lib/stats/pro-events';

const props = {
  fileHash: 'hash1',
  indices: null,
  totalCount: 42,
  filters: [],
  searchApplied: false,
  listState: 'settled' as const,
};

function asReader(isUnlocked: boolean): void {
  vi.mocked(useProExport).mockReturnValue({
    isEnabled: true,
    isUnlocked,
    checkoutState: 'idle',
    startCheckout: vi.fn(),
    resetCheckout: vi.fn(),
  });
}

describe('ResultsExportControls after a chunk-failure reload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    resetProSheetOpener();
  });

  const renderPage = () =>
    render(
      <>
        <ResultsExportControls {...props} />
        <ProSheetMount />
      </>
    );

  it('reopens the Pro sheet for the list it was asked for, building nothing', async () => {
    asReader(false);
    rememberExportModal({ modal: 'pro', fileHash: 'hash1', rowCount: 42 });

    renderPage();

    // The request is made in this control's mount effect, before ProSheetMount's
    // registers: the opener holds it until then.
    expect(await screen.findByRole('dialog')).toHaveTextContent('sheet export 42');
    expect(buildExport).not.toHaveBeenCalled();
    expect(downloadBlob).not.toHaveBeenCalled();
    // The sheet counts its own view when it draws; this control counts none.
    expect(proTelemetry.paywallView).not.toHaveBeenCalled();
    // Mounted, so consumed: a later reload of this tab does not reopen it.
    expect(takeExportResume('hash1')).toBeNull();
  });

  it.each([true, false])('reopens the format dialog (unlocked: %s)', async isUnlocked => {
    asReader(isUnlocked);
    rememberExportModal({ modal: 'format', fileHash: 'hash1' });

    renderPage();

    expect(await screen.findByRole('dialog')).toHaveTextContent('format dialog');
    expect(buildExport).not.toHaveBeenCalled();
  });

  it('opens nothing for another file', () => {
    asReader(false);
    rememberExportModal({ modal: 'pro', fileHash: 'other', rowCount: 42 });

    renderPage();

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  // Written at the click, erased once the modal is up: a normal open must leave nothing
  // behind, or an ordinary reload of /results would pop the dialog at the reader.
  it('leaves nothing behind after a dialog that loaded', async () => {
    asReader(false);
    buildExport.mockResolvedValue(new Blob(['<!doctype html>']));
    const { default: userEvent } = await import('@testing-library/user-event');
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: resultsEN.export.trigger }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(takeExportResume('hash1')).toBeNull();
  });
});
