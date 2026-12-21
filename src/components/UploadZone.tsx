import type { DiagnosticErrorCode, ParseWarning } from '@/core/types';
import { ALL_DIAGNOSTIC_ERROR_CODES, createDiagnosticError } from '@/core/types';
import { analytics } from '@/lib/analytics';
import type { ExportRequestFlow } from '@/hooks/useExportRequest';
import { useDismissedError } from '@/hooks/useDismissedError';
import { useIsTouchDevice } from '@/hooks/useIsTouchDevice';
import { Upload } from 'lucide-react';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLanguagePrefix } from '@/hooks/useLanguagePrefix';
import { usePageFileDrop } from '@/hooks/usePageFileDrop';
import { SITE_URL } from '@/config/entity';
import { cn } from '@/lib/utils';
import { POINTER_ONLY, TOUCH_ONLY } from './guide/ExportPath';
import { DiagnosticErrorScreen } from './DiagnosticErrorScreen';
import { FILE_INPUT_ID, FileButton } from './upload/FileButton';
import { PageDropOverlay } from './upload/PageDropOverlay';
import { DevErrorSelector } from './upload/DevErrorSelector';
import { UploadAdSlot } from './upload/UploadAdSlot';
import { CancelUploadButton } from './upload/CancelUploadButton';
import { FRESH_ONLY, RETURNED_ONLY, UploadPanel, type PanelVariant } from './upload/UploadPanel';
import { UploadGuideBlock } from './upload/UploadGuideBlock';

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
  const isTouchDevice = useIsTouchDevice();
  // Built from the language and not from `location`, which may carry utm parameters.
  const uploadUrl = `${SITE_URL}${useLanguagePrefix()}/upload`;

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

  const variant: PanelVariant = request.block === 'none' ? 'fresh' : request.block;
  // The panel's button is the page's one file control, and on a computer the whole page takes a
  // dropped file. Not behind a dialog: the guide or the question would hide the read it started.
  const isDraggingFile = usePageFileDrop(
    !isTouchDevice && isIdleAndUncovered(isProcessing, showsError, isGuideOpen, request),
    onUploadStart
  );

  const handleCancel = useRefocusAfterCancel(isProcessing, onCancel);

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

  return (
    <div className="mx-auto max-w-4xl py-10 md:py-24">
      {/* Screen reader announcement for upload status */}
      <div role="status" aria-live="polite" className="sr-only">
        {isProcessing &&
          t('zone.processingAria', { defaultValue: 'Processing your file, please wait...' })}
      </div>

      <div className="grid grid-cols-1 gap-12 lg:grid-cols-5">
        {/* Main column. Once the reader has asked Instagram it is the page's only column. */}
        <div
          className={cn(
            'flex flex-col gap-5 lg:col-span-3 lg:gap-8',
            ONE_COLUMN_WHEN_REQUESTED,
            request.isResolved && variant !== 'fresh' && ONE_COLUMN
          )}
        >
          {/* Title */}
          <div className="text-center md:text-start">
            <h1 className="mb-4 font-display text-4xl font-extrabold tracking-tight text-foreground md:text-6xl">
              {t('zone.title')}
            </h1>
            <p className="text-base font-medium text-muted-foreground md:text-lg">
              {t('zone.description')}
            </p>
          </div>

          {/* The panel plus its caption, deliberately tighter than the column gap: the privacy line
              is the button's caption, not a section of its own. */}
          <div className="flex flex-col gap-2">
            <UploadPanel
              variant={variant}
              isResolved={request.isResolved}
              calls={request.calls}
              uploadUrl={uploadUrl}
              isTouch={isTouchDevice}
              isProcessing={isProcessing}
              control={
                <PanelFileControl
                  variant={variant}
                  isResolved={request.isResolved}
                  isProcessing={isProcessing}
                  onFileInput={handleFileInput}
                  onCancel={handleCancel}
                />
              }
              onShowSteps={onShowSteps}
              onOpenGuide={() => onOpenWizard?.()}
            />

            {/* Mobile-only: the sidebar carries this on desktop. */}
            <p className="text-center text-xs font-medium text-muted-foreground lg:hidden">
              {t('zone.privacyMicro', {
                defaultValue: 'Your file never leaves your device',
              })}
            </p>
          </div>

          {/* One position in every state: a remount is a new ad request with no navigation,
              which AdSense counts as a refresh. */}
          <UploadAdSlot />

          {/* The guide, below the paid surface by operator ruling (2026-08-25), and only for a
              reader with nothing on file: one who has asked has the steps in the panel. Mobile
              only; on desktop the same block is the right column (direction A, operator). */}
          {showsGuide(request) && (
            <div className={cn('lg:hidden', !request.isResolved && FRESH_ONLY)}>
              <UploadGuideBlock onMetaLink={onMetaLink} />
            </div>
          )}
        </div>

        {showsGuide(request) && (
          <div
            className={cn(
              'hidden space-y-6 lg:col-span-2 lg:block',
              !request.isResolved && FRESH_ONLY
            )}
          >
            {/* Direction A (operator): the guide sits beside the upload, not under it. */}
            <UploadGuideBlock onMetaLink={onMetaLink} />
          </div>
        )}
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

/**
 * The main column alone, centred, once the reader has asked Instagram: from state after storage is
 * read, and before that from the mark the head script sets on <html>.
 */
const ONE_COLUMN = 'lg:col-span-5 lg:mx-auto lg:w-full lg:max-w-xl';
const ONE_COLUMN_WHEN_REQUESTED =
  '[.su-export-requested_&]:lg:col-span-5 [.su-export-requested_&]:lg:mx-auto [.su-export-requested_&]:lg:w-full [.su-export-requested_&]:lg:max-w-xl';

/** The request guide stands while nothing is on file, and in the prerendered pass behind a gate. */
function showsGuide(request: ExportRequestFlow): boolean {
  return !request.isResolved || request.block === 'none';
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

/** The panel's button label for the fresh variant: CSS picks the verb, a tap or a mouse. */
function FreshLabel({ className }: { className?: string }) {
  const { t } = useTranslation('upload');
  return (
    <span className={className}>
      <span className={TOUCH_ONLY}>{t('panel.button')}</span>
      <span className={POINTER_ONLY}>{t('panel.buttonPointer')}</span>
    </span>
  );
}

const LABEL_KEY = { waiting: 'request.upload', returned: 'request.uploadReturned' } as const;

/** The page's one file control, in the panel: its upload button, then Cancel during a read. */
function PanelFileControl({
  variant,
  isResolved,
  isProcessing,
  onFileInput,
  onCancel,
}: {
  variant: PanelVariant;
  isResolved: boolean;
  isProcessing: boolean;
  onFileInput: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onCancel?: () => void;
}) {
  const { t } = useTranslation('upload');
  let label: React.ReactNode;
  if (!isResolved) {
    // Prerendered: both labels, and the mark on <html> picks one before the first paint.
    label = (
      <>
        <FreshLabel className={FRESH_ONLY} />
        <span className={RETURNED_ONLY}>{t('request.uploadReturned')}</span>
      </>
    );
  } else if (variant === 'fresh') {
    label = <FreshLabel />;
  } else {
    label = <span>{t(LABEL_KEY[variant])}</span>;
  }
  return (
    <>
      <FileButton
        isProcessing={isProcessing}
        onFileInput={onFileInput}
        look={isResolved && variant === 'waiting' ? 'bordered' : 'filled'}
        className="min-h-12 gap-2 rounded-2xl px-6 py-3 text-sm"
      >
        <Upload size={18} className="shrink-0" aria-hidden="true" />
        {label}
      </FileButton>
      <CancelUploadButton isProcessing={isProcessing} onCancel={onCancel} />
    </>
  );
}
