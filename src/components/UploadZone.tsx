import type { DiagnosticErrorCode, ParseWarning } from '@/core/types';
import { ALL_DIAGNOSTIC_ERROR_CODES, createDiagnosticError } from '@/core/types';
import { analytics } from '@/lib/analytics';
import type { ExportRequestFlow } from '@/hooks/useExportRequest';
import { useDismissedError } from '@/hooks/useDismissedError';
import { useIsTouchDevice } from '@/hooks/useIsTouchDevice';
import { Info, Upload } from 'lucide-react';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePageFileDrop } from '@/hooks/usePageFileDrop';
import { DiagnosticErrorScreen } from './DiagnosticErrorScreen';
import { TouchUploadZone } from './upload/TouchUploadZone';
import { DesktopDropZone } from './upload/DesktopDropZone';
import { FILE_INPUT_ID, FileButton } from './upload/FileButton';
import { PageDropOverlay } from './upload/PageDropOverlay';
import { DevErrorSelector } from './upload/DevErrorSelector';
import { LoadingTips } from './upload/LoadingTips';
import { UploadAdSlot } from './upload/UploadAdSlot';
import { CancelUploadButton } from './upload/CancelUploadButton';
import { RequestBlock } from './upload/RequestBlock';
import { UploadGuideBlock } from './upload/UploadGuideBlock';

import type { DragValidation } from './upload/DesktopDropZone';

export interface UploadZoneProps {
  onUploadStart: (file: File) => void;
  onOpenWizard?: () => void;
  onCancel?: () => void;
  isProcessing?: boolean;
  parseWarnings?: ParseWarning[];
  request: ExportRequestFlow;
  /** A link to Meta was followed. It opens a new tab; this page stays. */
  onMetaLink: () => void;
  onShowSteps: () => void;
  /** Size of the last file picked; the error screen reads it. */
  fileSizeBytes?: number;
  /** The guide dialog is open over the page: a file dropped now would be read out of sight. */
  isGuideOpen?: boolean;
}

export function UploadZone({
  onUploadStart,
  onOpenWizard,
  onCancel,
  isProcessing = false,
  parseWarnings,
  request,
  onMetaLink,
  onShowSteps,
  fileSizeBytes,
  isGuideOpen = false,
}: UploadZoneProps) {
  const { t } = useTranslation('upload');
  const [isDragOver, setIsDragOver] = useState(false);
  const [dragValidation, setDragValidation] = useState<DragValidation>('none');
  const isTouchDevice = useIsTouchDevice();

  // Dev mode: preview any error state
  const [devErrorCode, setDevErrorCode] = useState<DiagnosticErrorCode | null>(null);

  // Check if we have a critical error that should show diagnostic screen
  const hasCriticalError = useMemo(() => {
    if (!parseWarnings?.length) return false;
    return parseWarnings.some(w => w.severity === 'error');
  }, [parseWarnings]);

  // Generate mock warnings for dev preview
  const devParseWarnings = useMemo(() => {
    if (!import.meta.env.DEV || !devErrorCode) return null;

    const diagnostic = createDiagnosticError(devErrorCode);
    return [
      {
        code: devErrorCode,
        message: diagnostic.message,
        severity: diagnostic.severity,
        fix: diagnostic.fix,
      },
    ] as ParseWarning[];
  }, [devErrorCode]);

  // Use dev warnings if in dev preview mode
  const effectiveWarnings = devParseWarnings ?? parseWarnings;
  const effectiveHasCriticalError = devParseWarnings ? true : hasCriticalError;
  const [isDismissed, dismissError] = useDismissedError(effectiveWarnings, request.calls);
  const showsError = errorStands(effectiveHasCriticalError, isDismissed, isProcessing);

  // While the waiting block stands, its button is the page's one file control. On a computer
  // the whole page then takes a dropped file, since the drop area is gone. Not behind a dialog:
  // the guide or the question would hide the read it started.
  const hasBlock = request.block !== 'none';
  const isDraggingFile = usePageFileDrop(
    hasBlock &&
      !isTouchDevice &&
      isIdleAndUncovered(isProcessing, showsError, isGuideOpen, request),
    onUploadStart
  );

  const handleCancel = useRefocusAfterCancel(isProcessing, onCancel);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);

    // Validate dragged file type via dataTransfer.items
    const items = e.dataTransfer.items;
    if (items.length > 0) {
      const item = items[0];
      const isZipType =
        item?.type === 'application/zip' ||
        item?.type === 'application/x-zip-compressed' ||
        item?.type === 'application/octet-stream';
      // dataTransfer.items may not expose type for all files, so treat empty type as unknown (valid)
      setDragValidation(item?.type && !isZipType ? 'invalid' : 'valid');
    }
  }, []);

  const handleDragLeave = useCallback(() => {
    setIsDragOver(false);
    setDragValidation('none');
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      setDragValidation('none');
      // Every dropped file goes to the upload flow, as a picked one does: a
      // non-ZIP is answered there with the NOT_ZIP screen and its event, where
      // a filter here used to discard it silently.
      const file = e.dataTransfer.files[0];
      if (file) {
        onUploadStart(file);
      }
    },
    [onUploadStart]
  );

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        analytics.uploadClick();
        onUploadStart(file);
      }
    },
    [onUploadStart]
  );

  const handleTryAgain = useCallback(() => {
    if (devErrorCode) {
      // Dev mode: reset to upload zone
      setDevErrorCode(null);
    }
    dismissError();
  }, [devErrorCode, dismissError]);

  // Show diagnostic error screen for critical errors (or dev preview)
  if (showsError) {
    return (
      <>
        <DiagnosticErrorScreen
          parseWarnings={effectiveWarnings}
          onTryAgain={handleTryAgain}
          onOpenWizard={onOpenWizard}
          fileSizeBytes={fileSizeBytes}
        />

        {/* Dev mode: Error selector overlay */}
        {import.meta.env.DEV && (
          <DevErrorSelector
            currentCode={devErrorCode}
            onSelect={setDevErrorCode}
            onClose={() => setDevErrorCode(null)}
          />
        )}
      </>
    );
  }

  // Compute drag border color based on file type validation
  const dragBorderClass =
    isDragOver && dragValidation === 'invalid'
      ? 'scale-[1.02] border-amber-500 bg-amber-50 shadow-2xl dark:bg-amber-950/20'
      : isDragOver
        ? 'scale-[1.02] border-primary bg-primary/10 shadow-2xl'
        : 'border-border bg-card shadow-sm hover:border-primary/50 hover:bg-primary/5 hover:shadow-xl';

  return (
    <div className="mx-auto max-w-4xl py-10 md:py-24">
      {/* Screen reader announcement for upload status */}
      <div role="status" aria-live="polite" className="sr-only">
        {isProcessing &&
          t('zone.processingAria', { defaultValue: 'Processing your file, please wait...' })}
      </div>

      <div className="grid grid-cols-1 gap-12 lg:grid-cols-5">
        {/* Main upload area - 3 columns */}
        <div className="flex flex-col gap-5 lg:col-span-3 lg:gap-8">
          {/* Title */}
          <div className="text-center md:text-start">
            <h1 className="mb-4 font-display text-4xl font-extrabold tracking-tight text-foreground md:text-6xl">
              {t('zone.title')}
            </h1>
            <p className="text-base font-medium text-muted-foreground md:text-lg">
              {t('zone.description')}
            </p>
          </div>

          {/* One line, no card chrome: three sentences here once cost ~110px of a 390px
              screen and pushed the paid block past the fold. */}
          <p className="text-center text-xs font-medium text-muted-foreground md:text-start md:text-sm">
            <Info
              size={14}
              className="me-1.5 inline shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            {t('zone.jsonShort')}
            {onOpenWizard && (
              <>
                {' '}
                <button
                  type="button"
                  onClick={() => onOpenWizard?.()}
                  className="inline font-semibold text-primary-strong underline underline-offset-2 hover:text-primary-strong/80"
                >
                  {t('zone.seeGuide', { defaultValue: 'See the step-by-step guide' })}
                </button>
              </>
            )}
          </p>

          <RequestBlock
            request={request}
            isProcessing={isProcessing}
            isTouch={isTouchDevice}
            control={
              <BlockFileControl
                isReturned={request.block === 'returned'}
                isProcessing={isProcessing}
                onFileInput={handleFileInput}
                onCancel={handleCancel}
              />
            }
            onShowSteps={onShowSteps}
          />

          {/* Upload zone plus its own caption, deliberately tighter than the
              column gap: the privacy line is the button's caption, not a
              section of its own. At gap-8 plus an mt-4 it read as 48px of
              nothing between the two. With the waiting block up, its button
              is the control, and only the caption stays here. */}
          <div className="flex flex-col gap-2">
            {!hasBlock && (
              <>
                {isTouchDevice ? (
                  <TouchUploadZone isProcessing={isProcessing} onFileInput={handleFileInput} />
                ) : (
                  <DesktopDropZone
                    isProcessing={isProcessing}
                    isDragOver={isDragOver}
                    dragValidation={dragValidation}
                    dragBorderClass={dragBorderClass}
                    onFileInput={handleFileInput}
                    onDrop={handleDrop}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                  />
                )}
                <CancelUploadButton isProcessing={isProcessing} onCancel={handleCancel} />
              </>
            )}

            {/* Mobile-only: the sidebar carries this on desktop. */}
            <p className="text-center text-xs font-medium text-muted-foreground lg:hidden">
              {t('zone.privacyMicro', {
                defaultValue: 'Your file never leaves your device',
              })}
            </p>
          </div>

          {/* Above the tips, not below them. LoadingTips returns null until a
              parse starts, so the whole list arrives in one frame and shifts
              everything after it down by its full height — enough to push this
              block off a 390px screen. Its own comment claims it cannot cause
              CLS, which is true between tips and false for the list. */}
          <UploadAdSlot />

          {/* Sibling of the drop zone: the desktop zone is a <label>, which
              cannot legally contain the affiliate link, and its fixed
              aspect-ratio box has no room for the cards. */}
          <LoadingTips isProcessing={isProcessing} />

          {/* The guide, below the paid surface by operator ruling
              (2026-08-25). Mobile-first ordering: the drop zone and its
              one-line escape hatch are what a reader holding a file needs;
              this block is for the reader who has none.

              Mobile only: on desktop the same block is the right column
              (direction A, operator). Two mount points, one component — the
              hidden one is display:none and so is out of the accessibility
              tree, not a duplicate for a screen reader. */}
          {/* Not under the waiting block: that reader has asked already, and the
              block carries "Show the steps again" (Lumen, 2026-12-21). */}
          {!hasBlock && <PhoneGuideTail onMetaLink={onMetaLink} onOpenWizard={onOpenWizard} />}
        </div>

        {/* Sidebar - desktop only; hidden on mobile to keep CTA visible without scroll */}
        <div className="hidden space-y-6 lg:block lg:col-span-2">
          {/* Direction A (operator): the guide sits beside the upload, not under it. */}
          <UploadGuideBlock onMetaLink={onMetaLink} />
        </div>
      </div>

      {isDraggingFile && <PageDropOverlay />}

      {/* Dev mode: Show error preview button */}
      {import.meta.env.DEV && !devErrorCode && (
        <div className="fixed bottom-4 start-4 z-50">
          <button
            onClick={() => setDevErrorCode('NOT_ZIP')}
            className="rounded-lg border border-zinc-700 bg-zinc-900/95 px-4 py-2 text-xs font-medium text-zinc-400 shadow-xl backdrop-blur transition-colors hover:bg-zinc-800 hover:text-zinc-200"
          >
            🔧 Dev: Preview Errors ({ALL_DIAGNOSTIC_ERROR_CODES.length})
          </button>
        </div>
      )}
    </div>
  );
}

/** A critical error the reader has not dismissed, outside a read: the diagnostic screen shows. */
function errorStands(hasCriticalError: boolean, isDismissed: boolean, isProcessing: boolean) {
  return hasCriticalError && !isDismissed && !isProcessing;
}

/** Nothing is being read, no error stands, and no dialog covers the page. */
function isIdleAndUncovered(
  isProcessing: boolean,
  showsError: boolean,
  isGuideOpen: boolean,
  request: ExportRequestFlow
): boolean {
  return !isProcessing && !showsError && !isGuideOpen && !request.isAsking;
}

/**
 * Cancel takes focus when a read starts (CancelUploadButton). Once a cancelled read has ended,
 * focus goes back to the file control rather than falling to <body>.
 */
function useRefocusAfterCancel(isProcessing: boolean, onCancel?: () => void) {
  const refocus = useRef(false);
  useEffect(() => {
    if (isProcessing || !refocus.current) return;
    refocus.current = false;
    document.getElementById(FILE_INPUT_ID)?.focus();
  }, [isProcessing]);
  if (!onCancel) return undefined;
  return () => {
    refocus.current = true;
    onCancel();
  };
}

/** The page's file control while the waiting block stands: its upload button, then Cancel. */
function BlockFileControl({
  isReturned,
  isProcessing,
  onFileInput,
  onCancel,
}: {
  isReturned: boolean;
  isProcessing: boolean;
  onFileInput: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onCancel?: () => void;
}) {
  const { t } = useTranslation('upload');
  return (
    <>
      <FileButton
        isProcessing={isProcessing}
        onFileInput={onFileInput}
        look={isReturned ? 'filled' : 'bordered'}
        className="min-h-12 gap-2 rounded-2xl px-6 py-3 text-sm"
      >
        <Upload size={18} className="shrink-0" aria-hidden="true" />
        <span>{t(isReturned ? 'request.uploadReturned' : 'request.upload')}</span>
      </FileButton>
      <CancelUploadButton isProcessing={isProcessing} onCancel={onCancel} />
    </>
  );
}

/** Below the offer on a phone: the guide, then its long-form escape hatch. */
function PhoneGuideTail({
  onMetaLink,
  onOpenWizard,
}: {
  onMetaLink: () => void;
  onOpenWizard?: () => void;
}) {
  const { t } = useTranslation('upload');
  return (
    <>
      <div className="lg:hidden">
        <UploadGuideBlock onMetaLink={onMetaLink} />
      </div>

      {/* Mobile-only, and last: it is the long-form escape hatch, so it can
              afford to sit below the offer and the tips. */}
      {onOpenWizard && (
        <div className="text-center lg:hidden">
          <button
            type="button"
            onClick={() => onOpenWizard?.()}
            className="inline-flex min-h-11 items-center px-3 text-xs font-semibold text-primary-strong underline underline-offset-2 hover:text-primary-strong/80"
          >
            {t('zone.notSureLink', {
              defaultValue: 'Not sure what to upload? See the guide',
            })}
          </button>
        </div>
      )}
    </>
  );
}
