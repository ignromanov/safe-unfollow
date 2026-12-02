import type { DiagnosticError, DiagnosticErrorCode, ParseWarning } from '@/core/types';
import { createDiagnosticError, mapWarningToDiagnosticCode } from '@/core/types';
import { Check, Copy, ExternalLink, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
    <div className="mx-auto max-w-2xl py-10 md:py-16">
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

        {/* Fix section — enhanced for HTML_FORMAT */}
        <div className="mb-8 rounded-2xl bg-card/70 p-6">
          <h3 className="mb-3 text-xs font-black uppercase tracking-widest text-foreground">
            {t('diagnostic.howToFix')}
          </h3>
          <p className="text-sm font-medium leading-relaxed text-muted-foreground">
            {t(`diagnostic.errors.${diagnosticError.code}.fix`, {
              defaultValue: diagnosticError.fix,
            })}
          </p>
        </div>

        {/* Actions. For a recoverable failure the wizard leads, because retrying
            the same file cannot work by construction — retry is pressed by 57.8%
            against 31.8% eventual success. It is a real link, not a button, so it
            supports cmd/middle-click and "copy link address" — and it still is,
            now that the guide's destination is a query on this same page
            rather than a route. Navigating to it opens the dialog, because the
            URL is what holds the dialog open (useGuideDialog). No handler is
            needed for that, which is why none was added. */}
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
          {onOpenWizard && (
            <PrefixedLink
              to={guideHref}
              samePathState={{ ...SAME_PATH_PUSH, source: 'error' }}
              state={ERROR_SOURCE_STATE}
              onClick={handleOpenWizard}
              className={recoverable ? PRIMARY_ACTION_CLASS : SECONDARY_ACTION_CLASS(colors)}
            >
              {recoverable ? t('diagnostic.reExportJson') : t('diagnostic.showMistakes')}
            </PrefixedLink>
          )}

          {onTryAgain && (
            <button
              type="button"
              onClick={handleTryAgain}
              className={recoverable ? SECONDARY_ACTION_CLASS(colors) : PRIMARY_ACTION_CLASS}
            >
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
