import { Download } from 'lucide-react';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { BadgeKey } from '@/core/types';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ACTION_CLASS } from '@/components/results/action-class';
import { Button } from '@/components/ui/button';
import { useAdViewability } from '@/hooks/useAdViewability';
import { useEdition } from '@/hooks/useEdition';
import { useProExport } from '@/hooks/useProExport';
import { registerExportOpener } from '@/lib/export/export-opener';
import {
  type ExportResume,
  forgetExportModal,
  hasExportResume,
  rememberExportModal,
  takeExportResume,
} from '@/lib/export/export-resume';
import { freeSampleLimit } from '@/lib/export/free-tier';
import { cameFromCheckout } from '@/lib/export/unlock';
import { isStaleChunkReloadPending } from '@/lib/stale-chunk-recovery';
import { cn } from '@/lib/utils';
import { onProSheetFailed, openProSheet } from '@/lib/pro/pro-sheet-opener';
import { openProSheetFromReceipt } from '@/lib/pro/pro-sheet-receipt';
import { analytics } from '@/lib/stats';

// Lazy: the export dialog and everything it pulls in (export builders, the
// worker) are needed only after a click. Keeping it out of the main bundle
// spares the ~99% of visitors who never open it. The Pro sheet is drawn by
// ProSheetMount in Layout (v1.8 · 06); the dialog's "Full file" button asks for it.
const ExportDialog = lazy(() =>
  import('./ExportDialog').then(module => ({ default: module.ExportDialog }))
);

export interface ResultsExportControlsProps {
  /** IndexedDB file hash for data lookup */
  fileHash: string;
  /** Currently visible account indices, or null for "all accounts" */
  indices: number[] | null;
  /** Total number of accounts in this dataset */
  totalCount: number;
  /** Badges the reader has applied, for the paid report to name */
  filters: BadgeKey[];
  /** Whether a search narrowed the list; the query text never travels */
  searchApplied: boolean;
  /** The open list as its heading names it, for the dialog to say what it exports. */
  listName: string;
  /**
   * `indices` is not the answer for the current selection yet (`null` would export every
   * account). The trigger stays focusable but does nothing: no build, no paywall, no event.
   */
  blocked?: boolean;
  /** `outline` where another action in the same row is the filled one. */
  variant?: 'default' | 'outline';
  /** Fill the width the parent gives, as a button of the results action row. */
  fullWidth?: boolean;
}

/**
 * Export trigger plus its modals.
 *
 * Owns the modal open/close state on purpose: keeping it here means opening the
 * paywall re-renders this control instead of the whole results view (and its
 * virtualized account list).
 *
 * The trigger does not state a price, because its click never bills: the rule is
 * "either the click gives you something, or the button says what it costs". Since
 * v1.8 · 11 · выбор формата the click opens the format dialog for every reader, and
 * its first button is a free file — ten rows of a long list, all of a short one — so
 * the value still comes before the offer, which is one more press away and never
 * opens by itself.
 */
export function ResultsExportControls({
  fileHash,
  indices,
  totalCount,
  filters,
  searchApplied,
  listName,
  blocked = false,
  variant = 'default',
  fullWidth = false,
}: ResultsExportControlsProps) {
  const { t } = useTranslation('results');
  const edition = useEdition();
  const pro = useProExport();
  // A build without keys exports too: the whole file on this computer, the free sample elsewhere.
  const isEnabled = pro.isEnabled || edition !== 'sold';
  const isUnlocked = pro.isUnlocked || edition === 'local';
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);
  const [hasError, setHasError] = useState(false);
  // "Export everyone" holds for one opening of the dialog, a reload inside it included.
  const [wholeFile, setWholeFile] = useState(false);
  // A Pro sheet to put back once the dialog it lay over is up again.
  const resumedSheetRef = useRef<Extract<ExportResume, { modal: 'pro' }> | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Above the early return by necessity: hooks placed after it would change in
  // count the moment `isEnabled` flips, which React rejects. Harmless when
  // disabled — nothing mounts, so the ref stays null and the hook no-ops.
  useAdViewability(triggerRef, isEnabled, () => analytics.exportTriggerViewable(isUnlocked));

  // The redirect back from checkout is captured in Layout, which cannot reach
  // this state — see lib/export/export-opener.ts. Registering here is what lets
  // that dialog end in "Choose a format" instead of a closed sheet, which is
  // the one activation path a buyer who has actually paid takes.
  //
  // Above the early return for the same reason as useAdViewability: the hook
  // count may not change when `isEnabled` flips. Guarded rather than skipped —
  // with the feature off there is no format dialog to hand anything to, and a
  // registration would make the other side offer a button that opens nothing.
  useEffect(() => {
    if (!isEnabled) return;
    return registerExportOpener(() => setIsExportDialogOpen(true));
  }, [isEnabled]);

  // The page a chunk-failure reload produced: put back the modal the reader asked for and
  // never saw (lib/export/export-resume.ts). Nothing is built before a format is chosen, so
  // nothing is rebuilt here either. The sheet's `paywall_view` is counted when it draws
  // (ProSheet), so the click whose chunk failed counted none and this one counts once.
  useEffect(() => {
    if (!isEnabled) return;
    const resume = takeExportResume(fileHash);
    if (!resume) return;
    if (resume.wholeFile) setWholeFile(true);
    if (resume.modal === 'pro') {
      // Written again, because take consumed it: if the sheet's own chunk fails
      // on this page too, the next reload still knows what was asked for.
      rememberExportModal(resume);
      if (!resume.wholeFile) return openProSheet('export', resume.rowCount);
      resumedSheetRef.current = resume;
      setIsExportDialogOpen(true);
    } else if (!cameFromCheckout()) {
      // After checkout the key dialog is opening; its "Choose a format" opens this one.
      setIsExportDialogOpen(true);
    }
  }, [isEnabled, fileHash]);

  // Checkout leaves the page after the sheet has spent its note, so the choice is noted on
  // the way out. A note still there is a modal not drawn yet, and it carries the choice.
  useEffect(() => {
    if (!wholeFile || !isExportDialogOpen) return;
    const note = (): void => {
      if (!hasExportResume()) {
        rememberExportModal({ modal: 'format', fileHash, wholeFile: true });
      }
    };
    window.addEventListener('pagehide', note);
    return () => window.removeEventListener('pagehide', note);
  }, [wholeFile, isExportDialogOpen, fileHash]);

  // The Pro sheet lives in Layout's mount now, outside this file's boundary: a sheet
  // whose chunk failed reports back, and lands on the same error line under the button.
  useEffect(
    () =>
      onProSheetFailed(request => {
        if (request.kind === 'sheet' && request.source === 'export') setHasError(true);
      }),
    []
  );

  if (!isEnabled) return null;

  const scope = wholeFile
    ? { indices: null, filters: [], searchApplied: false, listName: t('lists.all') }
    : { indices, filters, searchApplied, listName };
  const rowCount = scope.indices === null ? totalCount : scope.indices.length;

  // Warm the chunk on intent. The builders are not warmed here: they run in the
  // export worker, which `useExportWorker` creates on the first build.
  // A failed warm-up is swallowed: Vite has already dispatched `vite:preloadError`
  // for it, and the lazy render's own import reports the failure through the
  // boundary below. Left uncaught it was a second, unhandled rejection.
  const preloadModal = (): void => {
    import('./ExportDialog').catch(() => {});
  };

  // `pro` hands over the whole file; otherwise the free tier decides whether the view
  // is short enough to hand over whole (`small`) or is cut to the free rows (`free`).
  const mode = isUnlocked
    ? 'pro'
    : freeSampleLimit(scope.indices, totalCount) === null
      ? 'small'
      : 'free';

  const handleOpenChange = (open: boolean): void => {
    setIsExportDialogOpen(open);
    if (open) return;
    setWholeFile(false);
    // A page restored by Back may still hold the note written when it was left.
    if (wholeFile) forgetExportModal();
  };

  const handleDownloadClick = (): void => {
    if (blocked) return;
    analytics.exportClick(isUnlocked);
    setWholeFile(false);
    rememberExportModal({ modal: 'format', fileHash });
    setIsExportDialogOpen(true);
  };

  const rememberProSheet = (): void => {
    rememberExportModal({
      modal: 'pro',
      fileHash,
      rowCount,
      ...(wholeFile && { wholeFile }),
    });
  };

  // The dialog has mounted, so its note is spent; a resumed sheet is asked for only now,
  // which lands it on top.
  const handleDialogMounted = (): void => {
    forgetExportModal();
    const sheet = resumedSheetRef.current;
    if (sheet === null) return;
    resumedSheetRef.current = null;
    rememberExportModal(sheet);
    openProSheet('export', sheet.rowCount);
  };

  // "Full file — with Pro". The format the reader chose is counted by the dialog
  // (`export_format_select`) and goes no further: the sheet sells every format.
  // The format dialog stays open under the sheet: closing Pro lands the reader back on it,
  // and a purchase in this tab unlocks it in place (`ExportSheet` hands focus back).
  const handleUpgrade = (): void => {
    // The sheet counts its own view when it draws (ProSheet), so a chunk that fails
    // to load counts none and the resumed one counts once.
    rememberProSheet();
    openProSheet('export', rowCount);
  };

  // The same sheet, pressed on a free sample's receipt (E01). It never opens by itself
  // (v1.8 design §5.2). A chunk-failure reload resumes it as a plain export opening:
  // the resume note stores no `afterSave`, so that one view goes unmarked.
  const handleUpgradeFromReceipt = (): void => {
    rememberProSheet();
    openProSheetFromReceipt(rowCount);
  };

  return (
    <>
      {/* No aria-label: the visible text is the accessible name. An aria-label
          would silently replace it, leaving a voice-control user saying the
          words on the button and matching nothing (WCAG 2.5.3 Label in Name).
          `min-h-11` keeps the 44px touch target the icon button got from its
          padding. */}
      <div
        className={cn('flex flex-col gap-1', fullWidth ? 'items-stretch' : 'items-end shrink-0')}
      >
        {/* Filled primary, and it is only honest because the click never bills.
            While it opened an invoice, the loudest button on the page would have
            been a lure. It opens the format dialog, whose first button is a free
            file, and the Pro sheet only opens from an explicit second press
            (v1.8 · 11). Make the click lead to payment and this treatment has to
            go back to `outline` in the same commit.

            The text colour used to be overridden here, because
            `--primary-foreground` on `--primary` measured 3.95:1 in light mode
            and this 14px label needs 4.5:1. That premise is gone: the token was
            flipped to near-black in both themes, so the variant's own pairing
            now measures 5.00:1 flat and 5.85:1 on hover. Keeping the override
            would leave this button the one element in the app that does not
            read its colour from the variant — which is how the next palette
            change silently misses it. */}
        <Button
          ref={triggerRef}
          onClick={handleDownloadClick}
          onMouseEnter={preloadModal}
          onFocus={preloadModal}
          aria-disabled={blocked || undefined}
          variant={variant}
          className={cn(
            'h-auto min-h-11 gap-2 rounded-2xl px-4 py-2.5 font-bold',
            fullWidth && [ACTION_CLASS, 'w-full flex-1']
          )}
        >
          <Download size={18} aria-hidden="true" />
          {t('export.trigger')}
        </Button>
        {/* No caption under the button, free or Pro. "Free: the first 10 accounts"
            used to sit here in a 176px column that wrapped to three lines and crowded the
            "Showing N accounts" line at 360px. How much the file holds is now said where
            the choice is made: the scope bar at the top of the format dialog
            (ExportScopeBar, design-system/components/ExportTrigger). */}
        {/* A dead click is the worst outcome at the narrowest step of the
            funnel, and IndexedDB here has a known hang with no timeout. Reuses
            the export dialog's message rather than adding a tenth translation
            of the same sentence. */}
        {hasError && (
          <p role="alert" className="text-xs font-medium text-destructive-text">
            {t('export.dialog.error')}
          </p>
        )}
      </div>

      {/* A failed modal chunk stays here instead of reaching the app-wide boundary, whose
          "Something went wrong" screen is what iOS readers met at the step that pays. The
          event is still reported — ErrorBoundary reports before it renders a fallback. */}
      <ErrorBoundary fallback={<ModalChunkFailed onShown={() => setHasError(true)} />}>
        <Suspense fallback={null}>
          {isExportDialogOpen ? (
            <>
              <ExportDialog
                open={isExportDialogOpen}
                onOpenChange={handleOpenChange}
                fileHash={fileHash}
                {...scope}
                rowCount={rowCount}
                totalCount={totalCount}
                mode={mode}
                onExportEveryone={scope.indices === null ? undefined : () => setWholeFile(true)}
                onUpgrade={handleUpgrade}
                onUpgradeFromReceipt={handleUpgradeFromReceipt}
              />
              <OnDialogMounted run={handleDialogMounted} />
            </>
          ) : null}
        </Suspense>
      </ErrorBoundary>
    </>
  );
}

/**
 * Runs once the modal has mounted. It sits inside the Suspense boundary beside the lazy
 * modal, so its effect runs only when that chunk resolved and the modal committed — which is
 * when the remembered modal can be erased, so an ordinary reload reopens nothing.
 */
function OnDialogMounted({ run }: { run: () => void }): null {
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current();
  }, []);
  return null;
}

/**
 * Says nothing while the reload stale-chunk-recovery asked for is on its way — the page is
 * about to go, and the remembered modal will reopen on the next one. Otherwise it hands the
 * failure to the controls' own error line under the button, because an import the browser
 * has refused once is not retried by clicking again.
 */
function ModalChunkFailed({ onShown }: { onShown: () => void }): null {
  useEffect(() => {
    if (!isStaleChunkReloadPending()) onShown();
  }, [onShown]);
  return null;
}
