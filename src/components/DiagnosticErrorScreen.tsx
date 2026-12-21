import type { DiagnosticError, DiagnosticErrorCode, ParseWarning } from '@/core/types';
import { createDiagnosticError, mapWarningToDiagnosticCode } from '@/core/types';
import { Check, Copy, ExternalLink, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PrefixedLink } from '@/components/PrefixedLink';
import { SAME_PATH_PUSH, type GuideSourceState } from '@/hooks/useGuideDialog';
import { analytics } from '@/lib/analytics';
import {
  shouldShowReportIssue,
  generateGitHubIssueUrl,
  generateErrorDetails,
  getErrorIcon,
  getColorScheme,
  isRecoverable,
} from '@/lib/errors/diagnostic-utils';
import { guideHrefForError } from '@/lib/errors/wizard-routing';
import { NewTabHint } from '@/components/NewTabHint';

/**
 * What the recovery CTA names when it leaves the page it is rendered on. No
 * `pushedOntoSamePath`: that navigation genuinely did not push onto the same
 * path, and claiming it did would have `close()` pop the reader back to the
 * page they came from instead of shutting the dialog.
 */
const ERROR_SOURCE_STATE: GuideSourceState = { source: 'error' };

export interface DiagnosticErrorScreenProps {
  /** Error code for direct error display */
  errorCode?: DiagnosticErrorCode;
  /** Custom error message (overrides default) */
  errorMessage?: string;
  /** Parse warnings from parser (will extract first error) */
  parseWarnings?: ParseWarning[];
  /** Callback when user wants to try again */
  onTryAgain?: () => void;
  /** Callback to open wizard/guide */
  onOpenWizard?: (code?: DiagnosticErrorCode) => void;
  /** Size of the file that failed, when the caller saw it. */
  fileSizeBytes?: number;
}

/** Above this Instagram may have split the export, and only one part holds the follower lists. */
const MAYBE_SPLIT_BYTES = 1024 ** 3;

function SplitArchiveHint({ code, size = 0 }: { code: DiagnosticErrorCode; size?: number }) {
  const { t } = useTranslation('upload');
  if (code !== 'NOT_INSTAGRAM_EXPORT' || size <= MAYBE_SPLIT_BYTES) return null;
  return (
    <p className="mt-3 text-sm font-medium leading-relaxed text-muted-foreground">
      {t('diagnostic.errors.NOT_INSTAGRAM_EXPORT.fixLarge')}
    </p>
  );
}

/** Primary action: filled background, the control that can actually work. */
const PRIMARY_ACTION_CLASS =
  'flex min-h-12 cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-2xl bg-primary px-6 py-3 text-sm font-bold text-primary-foreground transition-all hover:bg-primary/90 hover:shadow-lg active:scale-95';

/** Secondary action: bordered, colour-matched to the error's scheme. */
function SECONDARY_ACTION_CLASS(colors: ReturnType<typeof getColorScheme>): string {
  return `flex min-h-12 cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-2xl border-2 ${colors.border} px-6 py-3 text-sm font-bold ${colors.title} transition-all hover:bg-white/50 active:scale-95 dark:hover:bg-black/20`;
}

export function DiagnosticErrorScreen({
  errorCode,
  errorMessage,
  parseWarnings,
  onTryAgain,
  onOpenWizard,
  fileSizeBytes,
}: DiagnosticErrorScreenProps) {
  const { t } = useTranslation('upload');

  // Derive diagnostic error from props
  const diagnosticError = useMemo((): DiagnosticError => {
    // Direct error code takes priority
    if (errorCode) {
      return createDiagnosticError(errorCode, errorMessage);
    }

    // Extract from parse warnings
    if (parseWarnings?.length) {
      const firstError = parseWarnings.find(w => w.severity === 'error');
      if (firstError) {
        const code = mapWarningToDiagnosticCode(firstError.code);
        return createDiagnosticError(code, firstError.message);
      }
    }

    // Fallback to unknown error
    return createDiagnosticError('UNKNOWN', errorMessage);
  }, [errorCode, errorMessage, parseWarnings]);

  const colors = getColorScheme(diagnosticError);
  const recoverable = isRecoverable(diagnosticError.code);
  const Icon = getErrorIcon(diagnosticError.icon);
  const [copied, setCopied] = useState(false);

  // Memoize GitHub URL to avoid recalculating on every render
  const gitHubIssueUrl = useMemo(() => generateGitHubIssueUrl(diagnosticError), [diagnosticError]);

  const showReportIssue = useMemo(
    () => shouldShowReportIssue(diagnosticError.code),
    [diagnosticError.code]
  );

  const guideHref = guideHrefForError('', diagnosticError.code);

  // Track error view on mount
  useEffect(() => {
    analytics.diagnosticErrorView(diagnosticError.code);
  }, [diagnosticError.code]);

  // This screen takes the uploader's place and the page keeps its scroll position, so a file
  // picked from a button lower down left the headline above the top of a phone screen.
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    rootRef.current?.scrollIntoView({ block: 'start' });
  }, [diagnosticError.code]);

  const handleTryAgain = useCallback(() => {
    analytics.diagnosticErrorRetry(diagnosticError.code);
    onTryAgain?.();
  }, [diagnosticError.code, onTryAgain]);

  // Analytics only: the anchor's href does the navigating (PrefixedLink),
  // and calling onOpenWizard here as well would push the same location twice.
  const handleOpenWizard = useCallback(() => {
    analytics.diagnosticErrorHelp(diagnosticError.code);
  }, [diagnosticError.code]);

  const handleReportIssue = useCallback(() => {
    analytics.diagnosticErrorReportIssue(diagnosticError.code);
  }, [diagnosticError.code]);

  const handleCopyDetails = useCallback(async () => {
    try {
      const details = generateErrorDetails(diagnosticError);
      await navigator.clipboard.writeText(details);
      setCopied(true);
      analytics.diagnosticErrorCopyDetails(diagnosticError.code);
      // Reset copied state after 2 seconds
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may fail in some contexts
    }
  }, [diagnosticError]);

  return (
    // The margin keeps the sticky site header off the card when it scrolls into view.
    <div ref={rootRef} className="mx-auto max-w-2xl scroll-mt-24 py-10 md:py-16">
      {/* Error card */}
      <div
        className={`animate-in slide-in-from-top-4 rounded-4xl border-2 ${colors.border} ${colors.bg} p-8 md:p-12`}
      >
        {/* Icon */}
        <div className={`mb-6 ${colors.icon}`}>{Icon}</div>

        {/* Title */}
        <h2 className={`mb-2 text-sm font-black uppercase tracking-widest ${colors.title}`}>
          {t(`diagnostic.errors.${diagnosticError.code}.title`, {
            defaultValue: diagnosticError.title,
          })}
        </h2>

        {/* Message */}
        <p className={`mb-6 text-base font-medium leading-relaxed md:text-lg ${colors.text}`}>
          {diagnosticError.code === 'UNKNOWN'
            ? diagnosticError.message
            : t(`diagnostic.errors.${diagnosticError.code}.message`, {
                defaultValue: diagnosticError.message,
              })}
        </p>

        {/* Fix section */}
        <div className="mb-8 rounded-2xl bg-card/70 p-6">
          <h3 className="mb-3 text-xs font-black uppercase tracking-widest text-foreground">
            {t('diagnostic.howToFix')}
          </h3>
          <p className="text-sm font-medium leading-relaxed text-muted-foreground">
            {t(`diagnostic.errors.${diagnosticError.code}.fix`, {
              defaultValue: diagnosticError.fix,
            })}
          </p>
          <SplitArchiveHint code={diagnosticError.code} size={fileSizeBytes} />
        </div>

        {/* The guide is a real link, not a button, so it supports cmd/middle-click and "copy link
            address". Following it opens the dialog, because the URL is what holds the dialog open
            (useGuideDialog). Some failures have no link: see guideHrefForError. */}
        <div
          className="flex flex-col gap-3 sm:flex-row"
          role="group"
          aria-label={t('diagnostic.actionsLabel')}
        >
          {/* Two states, because two facts. The gesture is the same from both
              render sites and is named on both props; the same-path MARK is
              not, and applies only where following the link stays on this
              page. On /upload it does, and the push is invisible: two entries,
              same path, the second differing only by a query, so nothing
              downstream can see it happened and useGuideDialog needs telling
              before it pops on close. ResultsPage renders this same screen,
              where the link leaves /results and a pop would undo the
              navigation the reader asked for — so the cross-path state
              deliberately carries no mark, only the name. PrefixedLink decides
              which of the two this is, because it is the half that builds the
              href; before it was given both, the /results half of this one
              button was counted as a plain URL visit. */}
          {onOpenWizard && guideHref && (
            <PrefixedLink
              to={guideHref}
              samePathState={{ ...SAME_PATH_PUSH, source: 'error' }}
              state={ERROR_SOURCE_STATE}
              onClick={handleOpenWizard}
              className={SECONDARY_ACTION_CLASS(colors)}
            >
              {t('diagnostic.showMistakes')}
            </PrefixedLink>
          )}

          {onTryAgain && (
            <button type="button" onClick={handleTryAgain} className={PRIMARY_ACTION_CLASS}>
              {!recoverable && <RefreshCw size={18} aria-hidden="true" />}
              {recoverable ? t('diagnostic.chooseDifferentFile') : t('diagnostic.tryAgain')}
            </button>
          )}
        </div>

        {/* Report Issue and Error Code Section */}
        <div className="mt-6 flex flex-col items-start gap-3 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
          {/* Error code badge with copy button */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{t('diagnostic.errorCode')}:</span>
            {/* dir="ltr" keeps the underscore-separated code intact next to an RTL
                label — same reasoning as the precedent the paywall set (PaywallModal, retired in v1.8 · 06). */}
            <code
              dir="ltr"
              className="rounded bg-muted px-2 py-1 font-mono text-xs text-foreground"
            >
              {diagnosticError.code}
            </code>
            <button
              type="button"
              onClick={handleCopyDetails}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              title={copied ? t('diagnostic.copied') : t('diagnostic.copyDetails')}
              aria-label={t('diagnostic.copyDetails')}
            >
              {copied ? (
                <Check size={14} aria-hidden="true" className="text-success" />
              ) : (
                <Copy size={14} aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Report Issue link (only for reportable errors) */}
          {showReportIssue && (
            <a
              href={gitHubIssueUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleReportIssue}
              className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ExternalLink size={14} aria-hidden="true" />
              {t('diagnostic.reportIssue')}
              <NewTabHint />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
