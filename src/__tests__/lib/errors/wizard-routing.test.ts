import { describe, expect, it } from 'vitest';
import { ALL_DIAGNOSTIC_ERROR_CODES, type DiagnosticErrorCode } from '@/core/types';
import { guideHrefForError } from '@/lib/errors/wizard-routing';

/** The advice on screen contradicts the guide, so there is nothing to link to. */
const NO_LINK = null;
/** The guide answers nothing in particular: open it without naming a step. */
const NO_STEP = '/upload?guide=1';

/**
 * Where every diagnosed failure sends the reader, stated once.
 *
 * Written out rather than derived: which step answers a failure is a judgement, not a property of
 * it. What is derived is the key set. The `Record` annotation does not make this exhaustive,
 * because tests are excluded from `tsconfig.json` (GH#70), so the check has to run: a code added
 * to the union without a decision here fails the suite instead of inheriting `default`.
 */
const EXPECTED_HREF: Record<DiagnosticErrorCode, string | null> = {
  FILE_TOO_LARGE: NO_LINK,
  TOO_MANY_ENTRIES: NO_LINK,
  HTML_FORMAT: NO_LINK,

  NOT_INSTAGRAM_EXPORT: '/upload?step=createExport',

  // The same step also says to leave everything else as it is.
  INCOMPLETE_EXPORT: '/upload?step=dateRange',
  NO_DATA_FILES: '/upload?step=dateRange',
  MISSING_FOLLOWING: '/upload?step=dateRange',
  MISSING_FOLLOWERS: '/upload?step=dateRange',

  NOT_ZIP: NO_STEP,
  INVALID_FOLLOWING_FORMAT: NO_STEP,
  INVALID_FOLLOWERS_FORMAT: NO_STEP,
  CORRUPTED_ZIP: NO_STEP,
  ZIP_ENCRYPTED: NO_STEP,
  EMPTY_FILE: NO_STEP,
  JSON_PARSE_ERROR: NO_STEP,
  INVALID_DATA_STRUCTURE: NO_STEP,
  WORKER_TIMEOUT: NO_STEP,
  WORKER_INIT_ERROR: NO_STEP,
  WORKER_CRASHED: NO_STEP,
  INDEXEDDB_ERROR: NO_STEP,
  QUOTA_EXCEEDED: NO_STEP,
  IDB_NOT_SUPPORTED: NO_STEP,
  IDB_PERMISSION_DENIED: NO_STEP,
  UPLOAD_CANCELLED: NO_STEP,
  CRYPTO_NOT_AVAILABLE: NO_STEP,
  NETWORK_ERROR: NO_STEP,
  UNKNOWN: NO_STEP,
};

describe('guideHrefForError', () => {
  it('routes every diagnostic code where the table says, and no code is unclassified', () => {
    const actual = Object.fromEntries(
      ALL_DIAGNOSTIC_ERROR_CODES.map(code => [code, guideHrefForError('', code)])
    );

    expect(actual).toEqual(EXPECTED_HREF);
  });

  it('opens the guide without a step when nothing was diagnosed', () => {
    expect(guideHrefForError('')).toBe('/upload?guide=1');
  });

  it('carries the locale prefix', () => {
    expect(guideHrefForError('/id', 'MISSING_FOLLOWERS')).toBe('/id/upload?step=dateRange');
    expect(guideHrefForError('/id', 'QUOTA_EXCEEDED')).toBe('/id/upload?guide=1');
    expect(guideHrefForError('/id', 'HTML_FORMAT')).toBeNull();
  });
});
