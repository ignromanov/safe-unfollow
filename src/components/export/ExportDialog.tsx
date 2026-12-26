import { CircleAlert, Download, FileJson, FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BadgeKey } from '@/core/types';
import { Button } from '@/components/ui/button';
import { WrapButton } from '@/components/ui/wrap-button';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  EXPORT_ACTION_CLASS,
  ExportReceiptActions,
  SavedScreen,
  UpgradeButton,
} from '@/components/export/ExportReceipt';
import { ExportScopeBar } from '@/components/export/ExportScopeBar';
import { ExportSheet } from '@/components/export/ExportSheet';
import { RevokedLicenseNotice, SupportMailtoLink } from '@/components/export/RevokedLicenseNotice';
import { useExportWorker } from '@/hooks/useExportWorker';
import { downloadBlob } from '@/lib/export/download';
import { exportFilename } from '@/lib/export/filename';
import { FREE_EXPORT_ROWS } from '@/lib/export/free-tier';
import { validateLicense } from '@/lib/export/license';
import { buildReportContext } from '@/lib/export/report-context';
import { HTML_REPORT_MAX_ROWS } from '@/lib/export/report-sections';
import {
  assertNever,
  type ExportFormat,
  type ExportListState,
  type ExportProgress,
  type ExportRequest,
} from '@/lib/export/types';
import {
  clearLicense,
  getStoredLicense,
  isStillStoredLicense,
  markValidatedThisSession,
  recordValidationSuccess,
  shouldValidateThisSession,
} from '@/lib/export/unlock';
import { analytics } from '@/lib/stats';
import { proTelemetry } from '@/lib/stats/pro-events';
/**
 * What the dialog may hand over (v1.8 · 11 · выбор формата):
 * - `pro`: the whole file;
 * - `small`: the whole view, free — it is at most PAYWALL_MIN_ROWS, nothing to sell;
 * - `free`: FREE_EXPORT_ROWS rows free, or the Pro sheet for the whole file.
 */
export type ExportDialogMode = 'pro' | 'free' | 'small';

export interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fileHash: string;
  indices: number[] | null;
  rowCount: number;
  totalCount: number;
  /** Badges the reader has applied; the report names them. */
  filters: BadgeKey[];
  /** Whether a search narrowed the list. The query text itself never crosses. */
  searchApplied: boolean;
  /** What the list to be exported is called, said above the formats. */
  listName: string;
  /** What the report calls the list, when that is not the names of its filters. */
  reportListName?: string | null;
  /** Until `settled` nothing of this list is counted, handed over or sold. */
  listState: ExportListState;
  /** Switches this opening to the whole file; absent when that is already what it holds. */
  onExportEveryone?: () => void;
  mode: ExportDialogMode;
  /** "Full file — with Pro", carrying the format the reader had chosen. `free` only. */
  onUpgrade: (format: ExportFormat) => void;
  /** The same, pressed on a free sample's receipt (E01): the caller marks it `afterSave`. */
  onUpgradeFromReceipt: () => void;
}

/** A search over everyone is no list: it is named by its matches, not by the file. */
function searchTotal({
  filters,
  searchApplied,
  totalCount,
}: Pick<ExportDialogProps, 'filters' | 'searchApplied' | 'totalCount'>): number | null {
  return searchApplied && filters.length === 0 ? totalCount : null;
}

/** The rows to build from. `null` is everyone: for a named list or a search it is a missing answer. */
function rowsOf({
  indices,
  filters,
  searchApplied,
}: Pick<ExportDialogProps, 'indices' | 'filters' | 'searchApplied'>): number[] | null {
  if (indices === null && (filters.length > 0 || searchApplied)) {
    throw new Error('The list to export has no rows of its own');
  }
  return indices;
}

function passesCeiling({
  mode,
  listState,
  rowCount,
}: Pick<ExportDialogProps, 'mode' | 'listState' | 'rowCount'>): boolean {
  return mode === 'pro' && listState === 'settled' && rowCount > HTML_REPORT_MAX_ROWS;
}

/** Listed in this order, report first: only it carries the way back (`?from=report`). */
const FORMATS: readonly ExportFormat[] = ['html', 'csv', 'json'];

const FORMAT_ICON: Record<ExportFormat, typeof FileText> = {
  html: FileText,
  csv: FileSpreadsheet,
  json: FileJson,
};

function toPercent(progress: ExportProgress | null): number {
  if (!progress || progress.total === 0) return 0;
  return Math.min(100, Math.round((progress.processed / progress.total) * 100));
}

// Progress fires roughly once per 1000 rows (CHUNK_SIZE in lib/export/data.ts), which
// is on the order of a thousand `onProgress` calls for a 1M-row export. The bar above
// stays at full resolution — it is aria-hidden and visual-only — but a screen reader
// announcing every one of those calls would be unusable. Rounding to the nearest 10%
// before it reaches the live region means the announced text only changes on a real
// milestone, so the DOM text is unchanged (and nothing is announced) between them.
function toMilestonePercent(progress: ExportProgress | null): number {
  return Math.floor(toPercent(progress) / 10) * 10;
}

function BuildingScreen({ progress, total }: { progress: ExportProgress | null; total: number }) {
  const { t, i18n } = useTranslation('results');
  return (
    <div className="flex flex-col gap-3">
      <DialogHeader className="text-start pe-8">
        <DialogTitle>{t('export.dialog.buildingTitle')}</DialogTitle>
        <DialogDescription>{t('export.dialog.buildingNote')}</DialogDescription>
      </DialogHeader>

      {/* aria-hidden, and the sr-only status below carries the same fact in words. */}
      <div aria-hidden="true" className="flex h-2 overflow-hidden rounded-full bg-muted">
        <div
          className="shrink-0 bg-primary transition-[width] duration-200"
          style={{ width: `${toPercent(progress)}%` }}
        />
      </div>

      {/* `tabular-nums`: this figure changes about once per 1000 rows, and
            proportional digits make the whole line shift on every tick. */}
      <p className="text-xs tabular-nums text-muted-foreground">
        {t('export.dialog.progress', {
          done: (progress?.processed ?? 0).toLocaleString(i18n.language),
          total: total.toLocaleString(i18n.language),
        })}
      </p>

      <p role="status" aria-live="polite" className="sr-only">
        {t('export.dialog.generating', { percent: toMilestonePercent(progress) })}
      </p>
    </div>
  );
}

interface FormatChoiceProps {
  format: ExportFormat;
  onChange: (format: ExportFormat) => void;
  disabled: boolean;
  /** The report stops at HTML_REPORT_MAX_ROWS: say so only for a whole file past it. */
  showCeiling: boolean;
  rowCount: number;
}

function FormatChoice({ format, onChange, disabled, showCeiling, rowCount }: FormatChoiceProps) {
  const { t, i18n } = useTranslation('results');
  return (
    <div className="flex flex-col gap-2">
      {/* Native radios: arrow keys, one tab stop and the checked state come from the
            browser, and the label wraps — the hint sets no width. */}
      <div role="radiogroup" aria-label={t('export.dialog.title')} className="flex flex-col gap-2">
        {FORMATS.map(option => {
          const Icon = FORMAT_ICON[option];
          return (
            <label
              key={option}
              className="flex cursor-pointer items-start gap-3 rounded-2xl border p-3 has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:disabled]:cursor-default has-[:disabled]:opacity-60"
            >
              <input
                type="radio"
                name="export-format"
                value={option}
                checked={format === option}
                disabled={disabled}
                onChange={() => onChange(option)}
                className="mt-1 h-4 w-4 shrink-0 accent-primary"
              />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-2 text-sm font-bold">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {t(`export.dialog.${option}`)}
                  {option === 'html' ? (
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary-strong">
                      {t('export.dialog.recommended')}
                    </span>
                  ) : null}
                </span>
                <span className="text-xs text-muted-foreground">
                  {t(`export.dialog.${option}Hint`)}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      {showCeiling && format === 'html' ? (
        <p className="text-xs text-muted-foreground">
          {t('export.dialog.htmlCeiling', {
            max: HTML_REPORT_MAX_ROWS.toLocaleString(i18n.language),
            count: rowCount.toLocaleString(i18n.language),
          })}
        </p>
      ) : null}
      {/* GH#285: a blank date cell is "not found in the file", not "never". */}
      <p className="text-xs text-muted-foreground">{t('export.dialog.datesNote')}</p>
    </div>
  );
}

/**
 * A purchase made from the Pro sheet laid over a sample's receipt unlocks this dialog in
 * place. The receipt of ten rows is then about a file the reader has outgrown: back to
 * the choice, which now offers the whole list.
 */
function visibleReceipt<T extends { sample: boolean }>(
  saved: T | null,
  mode: ExportDialogMode
): T | null {
  if (!saved) return null;
  return saved.sample && mode === 'pro' ? null : saved;
}

function ChoiceHeader({
  mode,
  rowCount,
  listName,
  listState,
  searchedIn,
  onExportEveryone,
}: Pick<ExportDialogProps, 'mode' | 'rowCount' | 'listName' | 'listState' | 'onExportEveryone'> & {
  /** The file's size when a search alone narrowed it, else `null`. */
  searchedIn: number | null;
}) {
  const { t } = useTranslation('results');
  const scopeRef = useRef<HTMLParagraphElement>(null);
  const switched = useRef(false);
  // The pressed button is gone with the switch: the line it rewrote takes the focus.
  useEffect(() => {
    if (!switched.current || onExportEveryone) return;
    switched.current = false;
    scopeRef.current?.focus();
  }, [onExportEveryone]);
  const settled = listState === 'settled';
  const scopeText = (): string => {
    if (searchedIn === null) {
      return settled ? t('export.dialog.scope', { list: listName, count: rowCount }) : listName;
    }
    // A search over everyone is named by its matches alone, and they may be still to come.
    return settled ? t('lists.matches', { matches: rowCount, total: searchedIn }) : '';
  };
  // A short view is handed over whole: the scope line already says all of it, so it is the description.
  const scopeDescribes = settled && mode === 'small';
  const ScopeLine = scopeDescribes ? DialogDescription : 'p';
  // Only the title clears the close button; the scope bar spans the full width,
  // flush with the format cards below it.
  return (
    <DialogHeader className="text-start gap-4">
      <DialogTitle className="pe-8">{t('export.dialog.title')}</DialogTitle>
      <div className="flex flex-col items-start">
        <ScopeLine
          ref={scopeRef}
          tabIndex={-1}
          className="rounded-sm text-sm font-semibold text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/80"
        >
          {scopeText()}
        </ScopeLine>
        {settled ? null : (
          <DialogDescription>
            {t(listState === 'failed' ? 'list.errorTitle' : 'loading.status')}
          </DialogDescription>
        )}
        {onExportEveryone ? (
          <Button
            variant="link"
            className="h-auto min-h-11 whitespace-normal px-0 text-start sm:h-auto"
            onClick={() => {
              switched.current = true;
              onExportEveryone();
            }}
          >
            {t('export.dialog.everyone')}
          </Button>
        ) : null}
      </div>
      {scopeDescribes || !settled ? null : (
        // How much the file holds is said before the press, where the choice is made —
        // not in a caption under the Export button (design-system/components/ExportTrigger).
        // The bar is the description, so a screen reader hears it with the title.
        <DialogDescription asChild>
          <div>
            <ExportScopeBar
              rows={mode === 'free' ? FREE_EXPORT_ROWS : rowCount}
              total={rowCount}
              isPro={mode === 'pro'}
            />
          </div>
        </DialogDescription>
      )}
    </DialogHeader>
  );
}

function DownloadButton({
  pending,
  disabled,
  sample,
  onClick,
}: {
  pending: boolean;
  disabled: boolean;
  sample: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation('results');
  return (
    <WrapButton
      size="lg"
      className={`${EXPORT_ACTION_CLASS} gap-2`}
      disabled={disabled}
      aria-busy={pending}
      onClick={onClick}
    >
      {pending ? (
        // Wrapper span, not the svg: transforms on SVG nodes are not reliably
        // hardware-accelerated, and <div> inside <button> is invalid HTML.
        <span className="animate-spin motion-reduce:animate-none">
          <Loader2 className="h-4 w-4" aria-hidden="true" />
        </span>
      ) : (
        <Download className="h-4 w-4" aria-hidden="true" />
      )}
      {sample
        ? t('export.dialog.downloadSample', { rows: FREE_EXPORT_ROWS })
        : t('export.dialog.download')}
    </WrapButton>
  );
}

export function ExportDialog({
  open,
  onOpenChange,
  fileHash,
  indices,
  rowCount,
  totalCount,
  filters,
  searchApplied,
  listName,
  reportListName,
  listState,
  onExportEveryone,
  mode,
  onUpgrade,
  onUpgradeFromReceipt,
}: ExportDialogProps) {
  const { t, i18n } = useTranslation('results');
  const { buildExport } = useExportWorker();
  // Not remembered between opens (operator, 2026-11-29): the dialog unmounts on close,
  // so every open starts on the report.
  const [format, setFormat] = useState<ExportFormat>('html');
  const [isPending, setIsPending] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [isRevoked, setIsRevoked] = useState(false);
  const [savedFile, setSaved] = useState<{ filename: string; sample: boolean } | null>(null);
  const sampleLimit = mode === 'free' ? FREE_EXPORT_ROWS : null;
  const saved = visibleReceipt(savedFile, mode);

  // The export stays usable while this runs: validate is bounded at 4s, and
  // blocking both buttons on it would leave a paying user staring at two
  // disabled buttons on a slow connection to defend against the narrow case
  // of a license disabled within that same window. The design already fails
  // open on every ambiguous answer, so nothing here can hand out the file to
  // someone who did not pay — it can only ever revoke.
  useEffect(() => {
    // Pro only: a free reader is not using a key here, so there is nothing to revoke —
    // and a lapsed pass's leftover record is `isProActive`'s business, not this dialog's.
    if (mode !== 'pro' || !shouldValidateThisSession()) return;

    const license = getStoredLicense();
    if (license === null) return;

    let isCurrent = true;

    void validateLicense(license.key, license.instanceId).then(result => {
      // Fail open: only an explicit negative revokes. A network problem must not
      // take the export away from someone who paid for it. A verdict about a key
      // replaced meanwhile (a checkout return) is about nothing this browser holds.
      const isSameLicense = isStillStoredLicense(license);
      if (isSameLicense && result.ok) {
        recordValidationSuccess();
      }
      const revoked =
        isSameLicense &&
        !result.ok &&
        (result.reason === 'invalid' ||
          result.reason === 'disabled' ||
          result.reason === 'not_found');
      if (revoked) {
        clearLicense();
        // PRO_LAST_VISIT_KEY (stats/pro-visit), written out: importing that module
        // here makes it a chunk of its own, and its name lands in the entry's
        // preload map (+34 B the entry does not have). The test binds the two.
        localStorage.removeItem('su-pro-last-visit');
        analytics.licenseRevoked();
      }
      // Act on the verdict even if the dialog was closed before this resolved —
      // skipping it would let a revoked license keep working for the rest of
      // the browser session, since shouldValidateThisSession() only allows one
      // check per session. Only the React state update below is conditional.
      markValidatedThisSession();
      if (!isCurrent) return;
      if (revoked) setIsRevoked(true);
    });

    return () => {
      isCurrent = false;
    };
  }, [mode]);

  const buildRequest = (chosen: ExportFormat): ExportRequest => {
    switch (chosen) {
      case 'csv':
      case 'json':
        return { format: chosen, sampleLimit };
      case 'html':
        return {
          format: chosen,
          report: buildReportContext(t, {
            listName: reportListName,
            lang: i18n.language,
            filters,
            searchApplied,
            rowCount,
            totalCount,
            sampleLimit,
          }),
        };
      default:
        return assertNever(chosen);
    }
  };

  const handleExport = async (): Promise<void> => {
    const chosen = format;
    proTelemetry.exportFormatSelect(chosen, mode === 'pro');
    setIsPending(true);
    setHasFailed(false);
    setProgress(null);

    try {
      const blob = await buildExport(
        buildRequest(chosen),
        fileHash,
        rowsOf({ indices, filters, searchApplied }),
        rowCount,
        setProgress
      );

      const isSample = sampleLimit !== null;
      const outputName = exportFilename(chosen, { sample: isSample });
      downloadBlob(blob, outputName);
      if (mode === 'pro') analytics.download(chosen, rowCount);
      else analytics.freeExportDownload(isSample, chosen);
      // Not onOpenChange(false). A blob download on iOS Safari can be silent, and 85%
      // of sessions are mobile — closing the dialog leaves the reader with no statement
      // that a file exists at all. The Pro sheet never opens by itself here (v1.8 design
      // §5.2): a sample's receipt leads with a button to it, and nothing more.
      setSaved({ filename: outputName, sample: isSample });
    } catch {
      // A failing export must not be silent — surface it and keep the dialog for a retry.
      setHasFailed(true);
      analytics.exportError(chosen);
    } finally {
      setIsPending(false);
      setProgress(null);
    }
  };

  const handleUpgrade = (): void => {
    proTelemetry.exportFormatSelect(format, false);
    onUpgrade(format);
  };

  // One screen at a time, and the header is the screen. Before this the sheet drew a
  // permanent "Export accounts" header and stacked the state's own header underneath
  // it, so the build screen carried two titles and the success screen still announced
  // itself as the offer the reader had already accepted. Precedence is the order a
  // reader travels: a file already written outranks everything, a build in flight
  // outranks a revocation that arrived while it ran (the file is not taken back
  // mid-write), and revocation outranks the offer.
  const view = saved !== null ? 'saved' : isPending ? 'building' : isRevoked ? 'revoked' : 'idle';
  const fileRows = sampleLimit ?? rowCount;

  const locked = isPending || listState !== 'settled';
  const choosing = view === 'idle' || view === 'building';

  return (
    <ExportSheet open={open} onOpenChange={onOpenChange}>
      {/* `text-start` everywhere in this flow, overriding DialogHeader's
          `text-center sm:text-start`. Below 640px — 85% of sessions — the base rule
          centred this title while every body under it was left-aligned. */}
      {view === 'idle' ? (
        <ChoiceHeader
          mode={mode}
          rowCount={rowCount}
          listName={listName}
          listState={listState}
          searchedIn={searchTotal({ filters, searchApplied, totalCount })}
          onExportEveryone={onExportEveryone}
        />
      ) : null}

      {view === 'building' ? <BuildingScreen progress={progress} total={fileRows} /> : null}

      {saved !== null ? (
        <SavedScreen filename={saved.filename} sample={saved.sample} total={rowCount} />
      ) : null}

      {/* Reuses LicenseDialog's revoked screen: a licence disabled mid-session is the same
          dead end as one that never activated, and the mailto footer below resolves either.
          Shown only ahead of a first save — a delivered file is not taken back. */}
      {view === 'revoked' ? <RevokedLicenseNotice /> : null}

      {choosing ? (
        <FormatChoice
          format={format}
          onChange={setFormat}
          disabled={isPending}
          showCeiling={passesCeiling({ mode, listState, rowCount })}
          rowCount={rowCount}
        />
      ) : null}

      {hasFailed && view === 'idle' ? (
        <p
          role="alert"
          className="flex items-start gap-2 text-sm leading-normal text-destructive-text"
        >
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0">{t('export.dialog.error')}</span>
        </p>
      ) : null}

      <DialogFooter className="flex-col gap-2 sm:flex-col sm:items-stretch">
        {choosing ? (
          <>
            <DownloadButton
              pending={isPending}
              disabled={locked}
              sample={mode === 'free'}
              onClick={() => void handleExport()}
            />
            {mode === 'free' ? (
              <UpgradeButton variant="outline" disabled={locked} onClick={handleUpgrade} />
            ) : null}
          </>
        ) : null}

        {view === 'revoked' ? <SupportMailtoLink /> : null}

        {saved !== null ? (
          <ExportReceiptActions
            sample={saved.sample}
            onAgain={() => setSaved(null)}
            onUpgrade={onUpgradeFromReceipt}
            onDone={() => onOpenChange(false)}
          />
        ) : null}
      </DialogFooter>
    </ExportSheet>
  );
}
