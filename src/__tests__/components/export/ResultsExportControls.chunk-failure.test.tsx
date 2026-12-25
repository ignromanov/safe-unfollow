import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

/**
 * A modal chunk fails to load on the click that should open it.
 *
 * Production, 2026-10-30 → 11-16: 22 `error_boundary` events reading "Importing a module
 * script failed.", 21 of them iOS, almost all on the export step. stale-chunk-recovery
 * reloads the page once; these tests pin the two halves around it: a quiet failure while the
 * reload is coming, and the open sheet written down so the reloaded page can put it back.
 *
 * Since v1.8 · 06 the paywall is the Pro sheet, drawn by `ProSheetMount` in Layout, so the
 * chunk this control still owns is the format dialog's — that is the one made to fail here.
 */

vi.mock('react-i18next', () => createI18nMock(resultsEN));
vi.mock('@/hooks/useProExport');
vi.mock('@/lib/export/download', () => ({ downloadBlob: vi.fn() }));
const buildExport = vi.fn();
vi.mock('@/hooks/useExportWorker', () => ({ useExportWorker: () => ({ buildExport }) }));
vi.mock('@/lib/analytics', () => ({ analytics: { errorBoundary: vi.fn() } }));
vi.mock('@/lib/pro/pro-sheet-opener', () => ({
  openProSheet: vi.fn(),
  onProSheetFailed: vi.fn(() => () => {}),
}));

let reloadPending = false;
vi.mock('@/lib/stale-chunk-recovery', () => ({
  isStaleChunkReloadPending: () => reloadPending,
}));

// The chunk failing to load, as the boundary meets it: the lazy component throws the error
// WebKit's rejected import carries. (A throwing mock factory does not reach this lazy import.)
vi.mock('@/components/export/ExportDialog', () => ({
  ExportDialog: () => {
    throw new TypeError('Importing a module script failed.');
  },
}));

import { ResultsExportControls } from '@/components/export/ResultsExportControls';
import { useProExport } from '@/hooks/useProExport';
import { analytics } from '@/lib/analytics';
import { takeExportResume } from '@/lib/export/export-resume';
import { openProSheet } from '@/lib/pro/pro-sheet-opener';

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

async function clickExport(): Promise<void> {
  const user = userEvent.setup();
  render(<ResultsExportControls {...props} />);
  await user.click(screen.getByRole('button', { name: resultsEN.export.trigger }));
}

describe('ResultsExportControls when a modal chunk fails', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    sessionStorage.clear();
    reloadPending = false;
    buildExport.mockResolvedValue(new Blob(['<!doctype html>']));
  });

  it('keeps the page and stays quiet while the reload it triggered is on its way', async () => {
    asReader(true);
    reloadPending = true;

    await clickExport();
    await waitFor(() => expect(analytics.errorBoundary).toHaveBeenCalled());

    expect(analytics.errorBoundary).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: resultsEN.export.trigger })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says the export failed, under the button, when no reload is coming', async () => {
    asReader(true);

    await clickExport();

    expect(await screen.findByRole('alert')).toHaveTextContent(resultsEN.export.dialog.error);
    expect(screen.getByRole('button', { name: resultsEN.export.trigger })).toBeInTheDocument();
  });

  // Written before the dialog is asked for, so the reload this failure triggers reopens it
  // for every reader — a free one too, since v1.8 · 11 — and nothing was built to lose.
  it.each([true, false])(
    'writes the format dialog down before asking for it (unlocked: %s)',
    async isUnlocked => {
      asReader(isUnlocked);

      await clickExport();
      await waitFor(() => expect(analytics.errorBoundary).toHaveBeenCalled());

      expect(takeExportResume('hash1')).toEqual({ modal: 'format', fileHash: 'hash1' });
      expect(buildExport).not.toHaveBeenCalled();
      expect(vi.mocked(openProSheet)).not.toHaveBeenCalled();
    }
  );
});
