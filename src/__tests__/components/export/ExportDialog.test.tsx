import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { BadgeKey } from '@/core/types';
import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock(resultsEN));

const buildExport = vi.fn();
vi.mock('@/hooks/useExportWorker', () => ({
  useExportWorker: () => ({ buildExport }),
}));

vi.mock('@/lib/export/download', () => ({ downloadBlob: vi.fn() }));

vi.mock('@/lib/export/license', () => ({ validateLicense: vi.fn() }));

vi.mock('@/lib/export/report-context', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/export/report-context')>();
  return { ...actual, buildReportContext: vi.fn(actual.buildReportContext) };
});

vi.mock('@/lib/stats', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/stats')>();
  return {
    ...actual,
    analytics: {
      ...actual.analytics,
      download: vi.fn(),
      exportError: vi.fn(),
      freeExportDownload: vi.fn(),
      licenseRevoked: vi.fn(),
    },
  };
});

vi.mock('@/lib/stats/pro-events', () => ({ proTelemetry: { exportFormatSelect: vi.fn() } }));

import { ExportDialog } from '@/components/export/ExportDialog';
import { downloadBlob } from '@/lib/export/download';
import { FREE_EXPORT_ROWS } from '@/lib/export/free-tier';
import { validateLicense } from '@/lib/export/license';
import { buildReportContext } from '@/lib/export/report-context';
import { HTML_REPORT_MAX_ROWS } from '@/lib/export/report-sections';
import {
  getStoredLicense,
  isProLapsed,
  resetUnlockCache,
  resetValidationFlag,
  storeLicense,
} from '@/lib/export/unlock';
import { PRO_LAST_VISIT_KEY } from '@/lib/stats/pro-visit';
import { analytics } from '@/lib/stats';
import { proTelemetry } from '@/lib/stats/pro-events';

const blob = new Blob(['csv'], { type: 'text/csv;charset=utf-8' });
const d = resultsEN.export.dialog;

const literal = (s: string) => s.replace(/[()]/g, ch => '\\' + ch);
// v1.8 · 11: a format is a radio, and one button downloads it. An option's accessible
// name is its label plus its hint, so lookups match the label as a prefix.
const html = new RegExp('^' + literal(d.html));
const csv = new RegExp('^' + literal(d.csv));
const json = new RegExp('^' + literal(d.json));
const sampleLabel = d.downloadSample.replace('{{rows}}', String(FREE_EXPORT_ROWS));

const downloadButton = () => screen.getByRole('button', { name: d.download });
const sampleButton = () => screen.getByRole('button', { name: sampleLabel });
const upgradeButton = () => screen.getByRole('button', { name: d.upgrade });
const scope = resultsEN.export.scope;
const scopeLine = (rows: number, total: number) =>
  scope.inFile
    .replace('{{rows}}', rows.toLocaleString('en'))
    .replace('{{total}}', total.toLocaleString('en'));
const moreLine = (rest: number) => scope.more.replace('{{rest}}', rest.toLocaleString('en'));

type User = ReturnType<typeof userEvent.setup>;

/** Pick a format and press the one download button, as a reader does. */
async function choose(user: User, format: RegExp): Promise<void> {
  await user.click(screen.getByRole('radio', { name: format }));
  const free = screen.queryByRole('button', { name: sampleLabel });
  await user.click(free ?? downloadButton());
}

const defaultProps = {
  open: true,
  onOpenChange: vi.fn(),
  fileHash: 'hash1',
  indices: null,
  rowCount: 42,
  totalCount: 100,
  filters: [] as BadgeKey[],
  searchApplied: false,
  listState: 'settled' as const,
  listName: resultsEN.lists.all,
  mode: 'pro' as const,
  onUpgrade: vi.fn(),
  onUpgradeFromReceipt: vi.fn(),
};

describe('ExportDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    buildExport.mockResolvedValue(blob);
  });

  // The sheet used to draw a permanent "Export accounts" header and stack each
  // state's own header under it, so the build and receipt screens carried two
  // DialogTitles — ambiguous \`aria-labelledby\` (GH#140), and visibly a stale
  // headline over the screen that replaced it. The header is the state now, and
  // this is the assertion that keeps it that way.
  // The close button's clearance (`pe-8`) sat on the whole header, so the scope bar
  // stopped 32px short of the format cards under it (owner device check, 2026-12-15).
  it('should reserve the close-button clearance on the title only, not on the scope bar', () => {
    render(<ExportDialog {...defaultProps} />);

    const title = screen.getByRole('heading');
    expect(title.className).toMatch(/\bpe-8\b/);
    expect(title.parentElement?.className ?? '').not.toMatch(/\bpe-\d/);
  });

  it('should reserve it on the title only in the small-view header', () => {
    render(<ExportDialog {...defaultProps} mode="small" />);

    const title = screen.getByRole('heading');
    expect(title.className).toMatch(/\bpe-8\b/);
    expect(title.parentElement?.className ?? '').not.toMatch(/\bpe-\d/);
  });

  it('should reserve it on the title only in the receipt header', async () => {
    const user = userEvent.setup();
    render(<ExportDialog {...defaultProps} />);

    await choose(user, csv);

    const title = await screen.findByRole('heading', { name: d.savedTitle });
    expect(title.className).toMatch(/\bpe-8\b/);
    expect(title.parentElement?.className ?? '').not.toMatch(/\bpe-\d/);
  });

  describe('one title per state', () => {
    it('should show only the format question while idle', () => {
      render(<ExportDialog {...defaultProps} />);

      expect(screen.getAllByRole('heading')).toHaveLength(1);
      expect(screen.getByRole('heading')).toHaveTextContent(d.title);
    });

    it('should replace the question with the receipt, not stack them', async () => {
      const user = userEvent.setup();
      render(<ExportDialog {...defaultProps} />);

      await choose(user, csv);

      await waitFor(() => {
        expect(screen.getByRole('heading')).toHaveTextContent(d.savedTitle);
      });
      expect(screen.getAllByRole('heading')).toHaveLength(1);
      expect(screen.queryByText(d.title)).not.toBeInTheDocument();
    });

    it('should replace the question while the file is being built', async () => {
      buildExport.mockImplementation(() => new Promise(() => {}));
      const user = userEvent.setup();
      render(<ExportDialog {...defaultProps} />);

      await choose(user, csv);

      await waitFor(() => {
        expect(screen.getByRole('heading')).toHaveTextContent(d.buildingTitle);
      });
      expect(screen.getAllByRole('heading')).toHaveLength(1);
    });

    // The only title that comes from another file (RevokedLicenseNotice, shared
    // with LicenseDialog) — so a change there can break this dialog silently.
    it('should replace the question with the revocation notice', async () => {
      localStorage.clear();
      resetUnlockCache();
      resetValidationFlag();
      storeLicense('38b1460a-5104-4067-a91d-77b872934d51', 'f90ec370-fd83-46a5-8bbd-44a241e78665');
      vi.mocked(validateLicense).mockResolvedValue({ ok: false, reason: 'disabled' });

      render(<ExportDialog {...defaultProps} />);

      expect(await screen.findByText(resultsEN.export.license.revokedTitle)).toBeInTheDocument();
      expect(screen.getAllByRole('heading')).toHaveLength(1);
      expect(screen.queryByText(d.title)).not.toBeInTheDocument();
    });
  });

  // Design §5.2 and operator 2026-11-29: the report is preselected because only it
  // carries the way back (\`?from=report\`), and the choice is never remembered.
  describe('the format choice', () => {
    it('should preselect the report', () => {
      render(<ExportDialog {...defaultProps} />);

      expect(screen.getByRole('radio', { name: html })).toBeChecked();
      expect(screen.getByRole('radio', { name: csv })).not.toBeChecked();
      expect(screen.getByRole('radio', { name: json })).not.toBeChecked();
    });

    it('should preselect the report again on the next open, whatever was chosen before', async () => {
      const user = userEvent.setup();
      const first = render(<ExportDialog {...defaultProps} />);
      await user.click(screen.getByRole('radio', { name: csv }));
      expect(screen.getByRole('radio', { name: csv })).toBeChecked();
      first.unmount();

      render(<ExportDialog {...defaultProps} />);

      expect(screen.getByRole('radio', { name: html })).toBeChecked();
    });

    it('should mark the report as recommended and list it first', () => {
      render(<ExportDialog {...defaultProps} />);

      const radios = screen.getAllByRole('radio');
      expect(radios[0]).toHaveAccessibleName(html);
      expect(radios[0]).toHaveAccessibleName(new RegExp(d.recommended));
      expect(radios).toHaveLength(3);
    });

    it('should tell the reader what each format is for', () => {
      render(<ExportDialog {...defaultProps} />);
      expect(screen.getByText(d.htmlHint)).toBeInTheDocument();
      expect(screen.getByText(d.csvHint)).toBeInTheDocument();
      expect(screen.getByText(d.jsonHint)).toBeInTheDocument();
    });
  });

  describe('for Pro', () => {
    it('should offer one Download button and no way to Pro', () => {
      render(<ExportDialog {...defaultProps} />);

      expect(downloadButton()).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: sampleLabel })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: d.upgrade })).not.toBeInTheDocument();
    });

    it('should download the whole file in the chosen format', async () => {
      const user = userEvent.setup();
      render(<ExportDialog {...defaultProps} />);

      await choose(user, csv);

      await waitFor(() => {
        expect(vi.mocked(downloadBlob)).toHaveBeenCalledWith(
          blob,
          expect.stringMatching(/^safeunfollow-\d{4}-\d{2}-\d{2}\.csv$/)
        );
      });
      expect(buildExport.mock.calls[0][0]).toEqual({ format: 'csv', sampleLimit: null });
      expect(vi.mocked(analytics.download)).toHaveBeenCalledWith('csv', 42);
      expect(analytics.freeExportDownload).not.toHaveBeenCalled();
    });

    it('should count the choice once, as unlocked', async () => {
      const user = userEvent.setup();
      render(<ExportDialog {...defaultProps} />);

      await choose(user, json);

      await waitFor(() => expect(vi.mocked(downloadBlob)).toHaveBeenCalled());
      expect(proTelemetry.exportFormatSelect).toHaveBeenCalledTimes(1);
      expect(proTelemetry.exportFormatSelect).toHaveBeenCalledWith('json', true);
    });

    it('should describe the list it exports, whole', () => {
      render(<ExportDialog {...defaultProps} rowCount={1500} />);

      // Formatted for the locale: "1500 accounts" read raw on the one dialog a buyer opens.
      expect(screen.getByText(scopeLine(1500, 1500))).toBeInTheDocument();
      expect(screen.getByText(resultsEN.export.scope.pro)).toBeInTheDocument();
      expect(screen.queryByText(/more with Pro/)).not.toBeInTheDocument();
    });
  });

  // Review Focus 5: ten rows in whichever format the reader picks.
  describe('for a free reader with more than the free rows', () => {
    const free = { ...defaultProps, mode: 'free' as const };

    it('should offer the free sample first and the full file second', () => {
      render(<ExportDialog {...free} />);

      const buttons = screen.getAllByRole('button').filter(b => b.textContent !== '');
      const sampleAt = buttons.indexOf(sampleButton());
      expect(sampleAt).toBeGreaterThanOrEqual(0);
      expect(sampleAt).toBeLessThan(buttons.indexOf(upgradeButton()));
      expect(screen.queryByRole('button', { name: d.download })).not.toBeInTheDocument();
    });

    it('should say what the free file holds before the click', () => {
      render(<ExportDialog {...free} rowCount={1284} />);

      expect(screen.getByText(scopeLine(FREE_EXPORT_ROWS, 1284))).toBeInTheDocument();
      expect(screen.getByText(resultsEN.export.scope.free)).toBeInTheDocument();
      expect(screen.getByText(moreLine(1274))).toBeInTheDocument();
      // The scope is the dialog's description: a screen reader hears it with the title.
      expect(screen.getByRole('dialog')).toHaveAccessibleDescription(
        expect.stringContaining(scopeLine(FREE_EXPORT_ROWS, 1284))
      );
    });

    it.each([
      ['csv', csv],
      ['json', json],
    ] as const)('should cut a %s file to the free rows', async (format, option) => {
      const user = userEvent.setup();
      render(<ExportDialog {...free} />);

      await choose(user, option);

      await waitFor(() => expect(vi.mocked(downloadBlob)).toHaveBeenCalled());
      expect(buildExport.mock.calls[0][0]).toEqual({ format, sampleLimit: FREE_EXPORT_ROWS });
      expect(vi.mocked(downloadBlob).mock.calls[0][1]).toMatch(
        new RegExp('^safeunfollow-\\d{4}-\\d{2}-\\d{2}-sample\\.' + format + '$')
      );
      expect(analytics.freeExportDownload).toHaveBeenCalledWith(true, format);
      expect(analytics.download).not.toHaveBeenCalled();
      expect(proTelemetry.exportFormatSelect).toHaveBeenCalledWith(format, false);
    });

    it('should cut the report to the free rows', async () => {
      const user = userEvent.setup();
      render(<ExportDialog {...free} />);

      await user.click(sampleButton());

      await waitFor(() => expect(vi.mocked(downloadBlob)).toHaveBeenCalled());
      const [request] = buildExport.mock.calls[0];
      expect(request.format).toBe('html');
      expect(request.report.sampleLimit).toBe(FREE_EXPORT_ROWS);
      expect(vi.mocked(downloadBlob).mock.calls[0][1]).toMatch(/-sample\.html$/);
    });

    it('should name the sample on its receipt and open nothing by itself', async () => {
      const user = userEvent.setup();
      render(<ExportDialog {...free} />);

      await choose(user, csv);

      expect(await screen.findByText(d.savedTitle)).toBeInTheDocument();
      expect(screen.getByText(/the first 10 of 42 accounts/)).toBeInTheDocument();
      expect(screen.getByText(scopeLine(FREE_EXPORT_ROWS, 42))).toBeInTheDocument();
      // v1.8 design §5.2: the Pro sheet never opens by itself after a free download.
      expect(free.onUpgrade).not.toHaveBeenCalled();
      expect(free.onUpgradeFromReceipt).not.toHaveBeenCalled();
    });

    it('should lead a sample receipt with the whole list, and not offer the same ten again', async () => {
      const user = userEvent.setup();
      render(<ExportDialog {...free} />);

      await choose(user, csv);
      await screen.findByText(d.savedTitle);

      const buttons = screen.getAllByRole('button');
      expect(screen.queryByRole('button', { name: d.again })).not.toBeInTheDocument();
      expect(buttons.indexOf(upgradeButton())).toBeLessThan(
        buttons.indexOf(screen.getByRole('button', { name: d.done }))
      );
      expect(upgradeButton().className).toMatch(/(^|\s)bg-primary(\s|$)/);

      // The receipt's button is told apart from the chooser's (E01, `after_save`).
      await user.click(upgradeButton());
      expect(free.onUpgradeFromReceipt).toHaveBeenCalledTimes(1);
      expect(free.onUpgrade).not.toHaveBeenCalled();
    });

    it('should go back to the choice when a purchase unlocks it under the receipt', async () => {
      const user = userEvent.setup();
      const { rerender } = render(<ExportDialog {...free} />);

      await choose(user, csv);
      await screen.findByText(d.savedTitle);
      rerender(<ExportDialog {...free} mode="pro" />);

      expect(await screen.findByRole('button', { name: d.download })).toBeInTheDocument();
      expect(screen.getByText(scopeLine(42, 42))).toBeInTheDocument();
    });

    it('should hand the chosen format to the Pro sheet, and build nothing', async () => {
      const user = userEvent.setup();
      render(<ExportDialog {...free} />);

      await user.click(screen.getByRole('radio', { name: json }));
      await user.click(upgradeButton());

      expect(free.onUpgrade).toHaveBeenCalledWith('json');
      expect(proTelemetry.exportFormatSelect).toHaveBeenCalledTimes(1);
      expect(proTelemetry.exportFormatSelect).toHaveBeenCalledWith('json', false);
      expect(buildExport).not.toHaveBeenCalled();
    });

    it('should not check a licence the reader does not use here', async () => {
      localStorage.clear();
      resetUnlockCache();
      resetValidationFlag();
      storeLicense('38b1460a-5104-4067-a91d-77b872934d51', 'f90ec370-fd83-46a5-8bbd-44a241e78665');

      render(<ExportDialog {...free} />);

      await waitFor(() => expect(sampleButton()).toBeEnabled());
      expect(validateLicense).not.toHaveBeenCalled();
    });
  });

  // PAYWALL_MIN_ROWS: a list this short is handed over whole, with no pitch.
  describe('for a free reader with a short list', () => {
    const small = { ...defaultProps, mode: 'small' as const, rowCount: 29 };

    it('should download every row, free, with no way to Pro', async () => {
      const user = userEvent.setup();
      render(<ExportDialog {...small} />);

      expect(screen.queryByRole('button', { name: d.upgrade })).not.toBeInTheDocument();
      await choose(user, csv);

      await waitFor(() => expect(vi.mocked(downloadBlob)).toHaveBeenCalled());
      expect(buildExport.mock.calls[0][0]).toEqual({ format: 'csv', sampleLimit: null });
      expect(vi.mocked(downloadBlob).mock.calls[0][1]).toMatch(/\d\.csv$/);
      expect(analytics.freeExportDownload).toHaveBeenCalledWith(false, 'csv');
      expect(proTelemetry.exportFormatSelect).toHaveBeenCalledWith('csv', false);
      expect(await screen.findByText(/all 29 accounts/)).toBeInTheDocument();
    });
  });

  // GH#285 PR-3: an empty date cell must not be read as "never" (copy §3.2).
  describe('dates note', () => {
    it('should explain a blank date before the download button', () => {
      render(<ExportDialog {...defaultProps} />);

      const noteEl = screen.getByText(d.datesNote);
      expect(
        noteEl.compareDocumentPosition(downloadButton()) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });

    it('should leave the receipt without it', async () => {
      const user = userEvent.setup();
      render(<ExportDialog {...defaultProps} />);
      await choose(user, csv);

      expect(await screen.findByText(d.savedTitle)).toBeInTheDocument();
      expect(screen.queryByText(d.datesNote)).not.toBeInTheDocument();
    });
  });

  it('should confirm the file instead of closing', async () => {
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    render(<ExportDialog {...defaultProps} onOpenChange={onOpenChange} />);
    await choose(user, csv);

    expect(await screen.findByText(d.savedTitle)).toBeInTheDocument();
    expect(screen.getByText(/\.csv/)).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(downloadBlob).toHaveBeenCalledOnce();
  });

  // A silent failure is the worst outcome here: the user has paid and gets
  // nothing back, with no explanation and no retry.
  it('should show an error and keep the dialog open when generation fails', async () => {
    buildExport.mockRejectedValueOnce(new Error('idb exploded'));
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    render(<ExportDialog {...defaultProps} onOpenChange={onOpenChange} />);

    await choose(user, csv);

    expect(await screen.findByRole('alert')).toHaveTextContent(d.error);
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(vi.mocked(downloadBlob)).not.toHaveBeenCalled();
    expect(vi.mocked(analytics.exportError)).toHaveBeenCalledWith('csv');
  });

  it('should let the user retry after a failure', async () => {
    buildExport.mockRejectedValueOnce(new Error('idb exploded'));
    const user = userEvent.setup();
    render(<ExportDialog {...defaultProps} />);

    await choose(user, csv);
    await screen.findByRole('alert');
    await user.click(downloadButton());

    await waitFor(() => {
      expect(vi.mocked(downloadBlob)).toHaveBeenCalledWith(
        blob,
        expect.stringMatching(/^safeunfollow-\d{4}-\d{2}-\d{2}\.csv$/)
      );
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('should mark the button busy and lock the choice while generating', async () => {
    let resolveBuild: (value: Blob) => void = () => {};
    buildExport.mockImplementationOnce(
      () =>
        new Promise<Blob>(resolve => {
          resolveBuild = resolve;
        })
    );
    const user = userEvent.setup();
    render(<ExportDialog {...defaultProps} />);

    await choose(user, csv);

    expect(downloadButton()).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('radio', { name: json })).toBeDisabled();

    resolveBuild(blob);
    await waitFor(() => {
      expect(screen.getByText(d.savedTitle)).toBeInTheDocument();
    });
  });

  it('should round the announced progress to 10% steps instead of every chunk', async () => {
    // Progress fires roughly once per 1000 rows — a thousand-plus calls on a
    // large export. The announced text must only change on a real milestone, or
    // a screen reader hears one announcement per chunk.
    let resolveBuild: (value: Blob) => void = () => {};
    buildExport.mockImplementationOnce(
      (
        _request: unknown,
        _hash: string,
        _indices: number[] | null,
        _total: number,
        onProgress?: (p: { processed: number; total: number }) => void
      ) => {
        onProgress?.({ processed: 1, total: 1000 });
        onProgress?.({ processed: 25, total: 1000 });
        onProgress?.({ processed: 340, total: 1000 });
        return new Promise<Blob>(resolve => {
          resolveBuild = resolve;
        });
      }
    );
    const user = userEvent.setup();
    render(<ExportDialog {...defaultProps} />);

    await choose(user, csv);

    const status = await screen.findByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveTextContent(d.generating.replace('{{percent}}', '30'));
    expect(status).not.toHaveTextContent('2%');
    expect(status).not.toHaveTextContent('34%');

    resolveBuild(blob);
    await waitFor(() => {
      expect(screen.getByText(d.savedTitle)).toBeInTheDocument();
    });
  });

  describe('html report', () => {
    it('should hand the filters and the search fact to the report builder', async () => {
      const user = userEvent.setup();
      const indices = Array.from({ length: 42 }, (_, index) => index);
      render(
        <ExportDialog {...defaultProps} indices={indices} filters={['mutuals']} searchApplied />
      );

      await choose(user, html);

      await waitFor(() => expect(vi.mocked(buildReportContext)).toHaveBeenCalled());
      expect(vi.mocked(buildReportContext).mock.calls[0][1]).toMatchObject({
        lang: 'en',
        filters: ['mutuals'],
        searchApplied: true,
        rowCount: 42,
        totalCount: 100,
        sampleLimit: null,
      });
      expect(vi.mocked(downloadBlob).mock.calls[0][1]).toMatch(/\d\.html$/);
      expect(vi.mocked(analytics.download)).toHaveBeenCalledWith('html', 42);
    });

    it('should warn about the ceiling only above it, and only while the report is chosen', async () => {
      const user = userEvent.setup();
      const note = d.htmlCeiling
        .replace('{{max}}', HTML_REPORT_MAX_ROWS.toLocaleString('en'))
        .replace('{{count}}', (HTML_REPORT_MAX_ROWS + 1).toLocaleString('en'));
      const { rerender } = render(
        <ExportDialog {...defaultProps} rowCount={HTML_REPORT_MAX_ROWS + 1} />
      );
      expect(screen.getByText(note)).toBeInTheDocument();

      await user.click(screen.getByRole('radio', { name: csv }));
      expect(screen.queryByText(note)).not.toBeInTheDocument();

      await user.click(screen.getByRole('radio', { name: html }));
      rerender(<ExportDialog {...defaultProps} rowCount={HTML_REPORT_MAX_ROWS} />);
      expect(screen.queryByText(/The report lists up to/)).not.toBeInTheDocument();
    });
  });

  describe('per-session validation', () => {
    beforeEach(() => {
      localStorage.clear();
      resetUnlockCache();
      resetValidationFlag();
      storeLicense('38b1460a-5104-4067-a91d-77b872934d51', 'f90ec370-fd83-46a5-8bbd-44a241e78665');
    });

    it('should keep the export available when validation fails on the network', async () => {
      vi.mocked(validateLicense).mockResolvedValue({ ok: false, reason: 'network' });

      render(<ExportDialog {...defaultProps} />);

      await waitFor(() => expect(validateLicense).toHaveBeenCalled());
      expect(downloadButton()).toBeEnabled();
      expect(getStoredLicense()).not.toBeNull();
    });

    it('should revoke the unlock when the license is disabled', async () => {
      vi.mocked(validateLicense).mockResolvedValue({ ok: false, reason: 'disabled' });

      render(<ExportDialog {...defaultProps} />);

      // Full terminal screen, not a red sentence: the choice and the button go
      // (a revoked key cannot start a build that will only fail later) and the
      // one action that can resolve it — email support — replaces them.
      expect(await screen.findByRole('alert')).toHaveTextContent(
        resultsEN.export.license.revokedTitle
      );
      expect(screen.queryByRole('radio')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: d.download })).not.toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: resultsEN.export.license.emailSupport })
      ).toHaveAttribute('href', expect.stringContaining('mailto:refunds@safeunfollow.app'));
      expect(getStoredLicense()).toBeNull();
      expect(analytics.licenseRevoked).toHaveBeenCalled();
    });

    it('should not block the download while validation is in flight', () => {
      vi.mocked(validateLicense).mockImplementationOnce(() => new Promise(() => {}));

      render(<ExportDialog {...defaultProps} />);

      expect(downloadButton()).toBeEnabled();
      expect(screen.getByRole('radio', { name: csv })).toBeEnabled();
    });

    it('should clear a revoked license even if the dialog unmounts before validation resolves', async () => {
      // Closing the dialog within the 4s validate window must not let a
      // revoked license keep working for the rest of the session.
      let resolveValidate: (result: { ok: false; reason: 'disabled' }) => void = () => {};
      vi.mocked(validateLicense).mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveValidate = resolve;
          })
      );

      localStorage.setItem(PRO_LAST_VISIT_KEY, String(Date.now()));
      const { unmount } = render(<ExportDialog {...defaultProps} />);
      unmount();

      resolveValidate({ ok: false, reason: 'disabled' });

      await waitFor(() => {
        expect(getStoredLicense()).toBeNull();
      });
      expect(analytics.licenseRevoked).toHaveBeenCalled();
      // velum-cdpo В2 §2: the visit clock goes with the license.
      expect(localStorage.getItem(PRO_LAST_VISIT_KEY)).toBeNull();
    });

    // Final review I1: a key activated while this check was in flight is not the one
    // the verdict is about.
    it('should not revoke a license that replaced the one it validated', async () => {
      const NEW_KEY = '9f6c5b2a-1234-4d5e-8f9a-0b1c2d3e4f5a';
      let resolveValidate: (result: { ok: false; reason: 'invalid' }) => void = () => {};
      vi.mocked(validateLicense).mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveValidate = resolve;
          })
      );

      render(<ExportDialog {...defaultProps} />);
      await waitFor(() => expect(validateLicense).toHaveBeenCalledTimes(1));
      storeLicense(NEW_KEY, 'a1b2c3d4-5e6f-4789-9abc-def012345678', 'year');
      resolveValidate({ ok: false, reason: 'invalid' });

      await waitFor(() => expect(downloadButton()).toBeEnabled());
      expect(getStoredLicense()?.key).toBe(NEW_KEY);
      expect(isProLapsed()).toBe(false);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('should validate only once per session', async () => {
      vi.mocked(validateLicense).mockResolvedValue({ ok: true });

      const first = render(<ExportDialog {...defaultProps} />);
      await waitFor(() => expect(validateLicense).toHaveBeenCalledTimes(1));
      first.unmount();

      render(<ExportDialog {...defaultProps} />);
      await waitFor(() => expect(downloadButton()).toBeEnabled());
      expect(validateLicense).toHaveBeenCalledTimes(1);
    });
  });

  it('should offer another export from the receipt, back on the choice', async () => {
    const user = userEvent.setup();
    render(<ExportDialog {...defaultProps} />);
    await choose(user, csv);
    await user.click(await screen.findByRole('button', { name: d.again }));

    expect(screen.getByRole('radio', { name: csv })).toBeInTheDocument();
  });

  it('should make "Export again" the primary action on the receipt, not "Done"', async () => {
    // design.md §4.4: "Export again" is "the whole point of having paid".
    const user = userEvent.setup();
    render(<ExportDialog {...defaultProps} />);
    await choose(user, csv);
    await screen.findByText(d.savedTitle);

    const buttons = screen.getAllByRole('button');
    const againButton = screen.getByRole('button', { name: d.again });
    const doneButton = screen.getByRole('button', { name: d.done });

    expect(buttons.indexOf(againButton)).toBeLessThan(buttons.indexOf(doneButton));
    expect(doneButton.className).toMatch(/\bborder\b/);
  });
});
