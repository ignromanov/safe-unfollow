import type { ExportStepKey } from '@/config/export-steps';
import type { DiagnosticErrorCode } from '@/core/types';

/** Failures whose advice asks for a different export than the one the guide describes. */
const CONTRADICTS_THE_GUIDE: ReadonlySet<DiagnosticErrorCode> = new Set([
  'FILE_TOO_LARGE',
  'TOO_MANY_ENTRIES',
  'HTML_FORMAT',
]);

/**
 * The guide step that answers this failure, or null when no single one does. A full disk or a
 * crashed worker is not fixed by any step, so the default names none.
 */
function guideStepForError(code?: DiagnosticErrorCode): ExportStepKey | null {
  switch (code) {
    case 'NOT_INSTAGRAM_EXPORT':
      return 'createExport';
    case 'INCOMPLETE_EXPORT':
    case 'NO_DATA_FILES':
    case 'MISSING_FOLLOWING':
    case 'MISSING_FOLLOWERS':
      return 'dateRange';
    default:
      return null;
  }
}

/**
 * Deep link into the guide for a failure's recovery, or null when the guide would contradict the
 * advice on screen. `prefix` is the caller's locale prefix, so this stays a pure function.
 */
export function guideHrefForError(prefix: string, code?: DiagnosticErrorCode): string | null {
  if (code && CONTRADICTS_THE_GUIDE.has(code)) return null;
  const step = guideStepForError(code);
  return step === null ? `${prefix}/upload?guide=1` : `${prefix}/upload?step=${step}`;
}
