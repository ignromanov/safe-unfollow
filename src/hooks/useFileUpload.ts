import { OPTIONAL_FILE_DRIFT_CODES } from '@/core/parsers/instagram-file-specs';
import { namesTruncatedFile } from '@/core/types';
import type { FileDiscovery, ParseWarning } from '@/core/types';
import { analytics } from '@/lib/analytics';
import type { ParseOutcome } from '@/lib/analytics';
import { extractErrorCode } from '@/lib/error-classifier';
import { forgetRequest } from '@/lib/export-request';
import { isValidZipFile } from '@/lib/file-validation';
import { dbCache, generateFileHash } from '@/lib/indexeddb/indexeddb-cache';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { parseOnMainThread, parseWithWorker } from '@/lib/parse-orchestration';
import type { ParseErrorData } from '@/lib/parse-orchestration';
import { newUploadId, withUpload } from '@/lib/stats/upload-context';
import { useAppStore } from '@/lib/store';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParseWorker } from './useParseWorker';

// Upload rate limiting (ms)
const UPLOAD_DEBOUNCE_MS = 1000;

/**
 * Report everything this parse observed about the export's shape, from whichever
 * of the three parse exit points reached it (worker success, worker failure,
 * main-thread fallback).
 *
 * One function rather than one per signal, because the two always fire together
 * and a future exit path that emits one and forgets the other is a diagnostic
 * that silently does not fire — the failure class this whole change exists to
 * remove.
 *
 * **Optional-file drift (GH#21)**: files whose top-level shape we no longer
 * recognise parse to an empty map that is indistinguishable from "the user has
 * none", and severity `'warning'` is rendered nowhere — `UploadZone.tsx` and
 * `DiagnosticErrorScreen.tsx` both read only `'error'` — so this event is the
 * whole detection surface. Reported on the failure path too: drift is a fact
 * about the export, not about whether the upload finished, and a format change
 * would plausibly hit several files at once, so drift accompanying a failure is
 * precisely the case worth seeing.
 *
 * **Label resolution (GH#21 Task 5)**: `mode` is `undefined` only when nothing
 * was parsed this call — an exception thrown before `parseInstagramZipFile` ever
 * ran (e.g. the worker's own IndexedDB-quota branch, which never posts
 * `labelResolutionMode`) — and silently no-ops rather than reporting a
 * fabricated mode.
 *
 * Both must run on the main thread: `enqueueEvent` and `trackEvent` return early
 * on `typeof window === 'undefined'` (`lib/stats/queue.ts`, `lib/stats/core.ts`),
 * and a Web Worker's global is `self`, so emitting from the parser itself would
 * be a silent no-op. Both signals already cross the boundary inside the result.
 *
 * Takes the whole `ParseErrorData` rather than one parameter per signal. The
 * success paths already hold a structurally compatible result, and the failure
 * path already throws this exact shape (`guardFailure` below, and both throwers
 * in `parse-orchestration.ts`), so a new parse fact costs one destructured name
 * here instead of a fourth positional argument at three call sites and a fourth
 * hand-written `error as { field?: T }` cast on the failure path.
 */
function reportParseDiagnostics(data: ParseErrorData, uploadId: string): void {
  withUpload(uploadId, () => emitParseDiagnostics(data));
}

function emitParseDiagnostics({
  warnings,
  discovery,
  labelResolutionMode,
  truncatedRelationshipFile,
  datesFitted,
}: ParseErrorData): void {
  for (const warning of warnings ?? []) {
    if (OPTIONAL_FILE_DRIFT_CODES.has(warning.code)) {
      analytics.optionalFileFormatDrift(warning.code, discovery?.format);
    }
  }

  if (labelResolutionMode) {
    analytics.usernameLabelResolution(labelResolutionMode);
  }

  // Reported here rather than on `fileUploadSuccess` for the reason the drift
  // event above is: this is a fact about the export, not about whether the
  // upload finished, and a truncated export finishes — that is the defect. It
  // also keeps the cache path silent, which is right, because a returning
  // reader re-opening the same file has not measured anything new.
  //
  // Two events, and the split is the fix of 2026-08-25. The verdict goes out on
  // every parse; the truncation event only when a file is actually named.
  //
  // This was one `if (truncatedRelationshipFile)`, and that line is where the
  // defect did its damage. It read as "was a file short?" and meant "is the
  // value truthy?", which was the same question only while both quiet answers
  // were `null`. So an export whose timestamps the detector could not judge
  // fell through the gate silently and wrote no row anywhere — the layer with
  // the least excuse for it, since telemetry is the one thing here that costs
  // the reader nothing and is the only record that outlives the session.
  if (truncatedRelationshipFile) {
    // `datesFitted` (GH#156) is passed only when it exists, rather than as an
    // explicit `undefined` third argument — `analytics.relationshipSkewVerdict`
    // reads it the same way either way, but a call with an explicit `undefined`
    // is a DIFFERENT call than one with two arguments as far as a spy recording
    // it is concerned, and every JSON-only test in this file asserts a two-
    // argument call. Omitting keeps those honest instead of forcing them to
    // assert a fact ("no HTML file was involved") they were never about.
    analytics.relationshipSkewVerdict(
      truncatedRelationshipFile,
      discovery?.format,
      ...(datesFitted === undefined ? [] : [datesFitted])
    );

    // Deliberately not `!== 'no-skew'`. Only these two name a file, and the
    // value is sent as an event field: a verdict that slipped through would
    // publish `insufficient-data` into a series whose whole meaning is "a file
    // was short", corrupting the one number we have about the defect.
    if (namesTruncatedFile(truncatedRelationshipFile)) {
      analytics.relationshipFileTruncated(truncatedRelationshipFile);
    }
  }
}

/**
 * Build the error a pre-parse guard throws, carrying the code that identifies
 * it rather than only the sentence shown to the reader.
 *
 * GH#35 — the guards used to report the failure themselves and then throw a
 * bare `new Error(message)`. That message has already been through i18n, so the
 * catch below ran `extractErrorCode` over translated prose, got `UNKNOWN`, and
 * reported the same failure a second time: 296 phantom `upload_error_unknown`
 * events against 307 real `upload_error_not_zip` in the 24 Jul – 12 Aug window.
 *
 * The fix is one reporting point, not two. Reporting stays in the catch, which
 * every failure passes through, and the guards' job is to make their failure
 * classifiable when it arrives there.
 *
 * `ParseErrorData` is the shape `parse-orchestration` already rejects with from
 * the worker and main-thread paths, so the catch reads one structure from all
 * three sources rather than a per-thrower one.
 *
 * The guards do not paint the error screen either, for the same reason. The
 * catch sets identical state from `err.message` and `err.warnings` in the same
 * synchronous tick — `store.ts` merges with `?? state.x`, so a second call
 * could only differ where the catch declines to paint at all. It declines on
 * one path: an upload cancelled during `await isValidZipFile` returned to the
 * reader's own cancellation, and the guard's copy used to overwrite that with
 * an error screen for a file they had already given up on.
 */
function guardFailure(warning: ParseWarning): Error & ParseErrorData {
  return Object.assign(new Error(warning.message), {
    code: warning.code,
    warnings: [warning],
  });
}

/**
 * Check if this is a return upload and track it.
 *
 * Derived from IndexedDB's `files` store rather than a separate localStorage
 * key so no cross-session tracking identifier survives outside the user's own
 * stored exports (v1.8 task 09 / T5).
 */
async function trackReturnUploadIfApplicable(fileHash: string): Promise<void> {
  try {
    const files = await indexedDBService.getAllFiles();
    let latestPreviousMs: number | null = null;

    for (const file of files) {
      if (file.fileHash === fileHash) continue;
      const timestamp = file.uploadDate instanceof Date ? file.uploadDate.getTime() : NaN;
      if (!Number.isNaN(timestamp) && (latestPreviousMs === null || timestamp > latestPreviousMs)) {
        latestPreviousMs = timestamp;
      }
    }

    if (latestPreviousMs !== null) {
      const daysSince = Math.max(
        0,
        Math.floor((Date.now() - latestPreviousMs) / (1000 * 60 * 60 * 24))
      );
      analytics.returnUpload(daysSince);
    }
  } catch {
    // Non-critical telemetry; never fail the upload flow
  }
}

export function useFileUpload() {
  const abortControllerRef = useRef<AbortController | null>(null);
  const lastUploadRef = useRef<number>(0);

  // Progress tracking
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processedCount, setProcessedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  // Store actions
  const setUploadInfo = useAppStore(s => s.setUploadInfo);
  const { t } = useTranslation('upload');

  // Web Worker for file parsing
  const { workerRef, isWorkerReady } = useParseWorker();

  const handleZipUpload = useCallback(
    // eslint-disable-next-line complexity -- Upload handler has high complexity due to multiple error paths, cache checks, and state management
    async (file: File) => {
      // Debounce rapid uploads
      const now = Date.now();
      if (now - lastUploadRef.current < UPLOAD_DEBOUNCE_MS) {
        return;
      }
      lastUploadRef.current = now;

      const uploadDate = new Date();
      const startTime = performance.now();
      const fileSizeMb = file.size / (1024 * 1024);

      // Reported in the `finally` below. Defaults to 'error' so an exit path
      // added later is counted pessimistically rather than silently dropped.
      let outcome: ParseOutcome = 'error';

      // Reset progress
      setUploadProgress(0);
      setProcessedCount(0);
      setTotalCount(0);

      // Cancel any ongoing operations
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();

      // Update store for immediate UI feedback
      setUploadInfo({
        currentFileName: file.name,
        uploadStatus: 'loading',
        uploadError: null,
        fileSize: file.size,
        uploadDate,
      });

      let fileHash: string;

      // Every event of this attempt carries this `upload_id`. Each emit is
      // wrapped, not the attempt: a second file can be dropped while this one
      // parses, and the two must not share or swap ids.
      const uploadId = newUploadId();

      try {
        // Validate ZIP file before processing
        const isZip = await isValidZipFile(file);
        if (!isZip) {
          const notZipWarning: ParseWarning = {
            code: 'NOT_ZIP',
            message: t('diagnostic.errors.NOT_ZIP.message'),
            severity: 'error',
            fix: t('diagnostic.errors.NOT_ZIP.fix'),
          };

          throw guardFailure(notZipWarning);
        }

        // Generate file hash for cache lookup and analytics correlation
        fileHash = await generateFileHash(file);

        // Track upload start with file hash
        withUpload(uploadId, () => analytics.fileUploadStart(fileSizeMb));

        // Check IndexedDB cache first
        const cachedData = await dbCache.get(fileHash);

        if (cachedData) {
          // Restore data from cache
          // Data is in IndexedDB, just update metadata

          setUploadInfo({
            currentFileName: cachedData.metadata.name,
            uploadStatus: 'success',
            uploadError: null,
            fileSize: cachedData.metadata.size,
            uploadDate: cachedData.metadata.uploadDate,
            fileHash: fileHash,
            accountCount: cachedData.metadata.accountCount,
          });

          // Track success from cache. `format` is omitted (GH#156): nothing was
          // parsed this call — the cache holds no discovery to report, and a
          // fabricated 'unknown' would read as a measurement rather than the
          // omission it is.
          withUpload(uploadId, () =>
            analytics.fileUploadSuccess(cachedData.metadata.accountCount, true)
          );

          forgetRequest();
          outcome = 'cached';
          return;
        }

        // Use Web Worker for file parsing if available, otherwise fallback to main thread
        let accountCount: number = 0;
        let resultFileHash: string = fileHash;
        // GH#156: hoisted the same way accountCount/resultFileHash are, so
        // fileUploadSuccess can report the export's shape below.
        let discovery: FileDiscovery | undefined;
        // Worker path only; see `ParseResult.badgeCounts`.
        let badgeCounts: Record<string, number> | undefined;

        const handleProgress = (progress: number, processed: number, total: number) => {
          setUploadProgress(progress);
          setProcessedCount(processed);
          setTotalCount(total);
        };

        if (workerRef.current && isWorkerReady()) {
          // Parse file using Web Worker with progress updates
          try {
            const result = await parseWithWorker(
              workerRef.current,
              file,
              fileHash,
              handleProgress,
              abortControllerRef.current?.signal
            );

            accountCount = result.accountCount;
            resultFileHash = result.fileHash;
            discovery = result.discovery;
            badgeCounts = result.badgeCounts;

            // Store warnings and discovery from worker
            if (result.warnings || result.discovery) {
              setUploadInfo({
                parseWarnings: result.warnings ?? [],
                fileDiscovery: result.discovery,
              });
            }
            reportParseDiagnostics(result, uploadId);
          } catch (error) {
            // Extract warnings/discovery from error if available
            if (error instanceof Error && 'warnings' in error) {
              const failure = error as Error & ParseErrorData;
              setUploadInfo({
                parseWarnings: failure.warnings ?? [],
                fileDiscovery: failure.discovery,
              });
              reportParseDiagnostics(failure, uploadId);
            }
            throw error;
          }
        } else {
          // Fallback: parse on main thread
          const result = await parseOnMainThread(
            file,
            fileHash,
            abortControllerRef.current?.signal
          );

          accountCount = result.accountCount;
          resultFileHash = result.fileHash;
          discovery = result.discovery;

          // Store warnings and discovery from main thread parsing
          setUploadInfo({
            parseWarnings: result.warnings ?? [],
            fileDiscovery: result.discovery,
          });
          reportParseDiagnostics(result, uploadId);
        }

        // Data already cached in IndexedDB by worker during chunked processing

        // The worker's store clears only the worker's caches. This thread may hold
        // "no date column" entries and row readers for the same hash from before a
        // re-upload, which would keep dates hidden until a reload.
        indexedDBService.clearCaches(resultFileHash);

        setUploadInfo({
          currentFileName: file.name,
          uploadStatus: 'success',
          uploadError: null,
          fileSize: file.size,
          uploadDate,
          fileHash: resultFileHash,
          accountCount: accountCount,
        });

        withUpload(uploadId, () =>
          analytics.fileUploadSuccess(
            accountCount,
            false,
            discovery?.format,
            discovery?.mixedRelationshipFormats,
            discovery?.duplicateRelationshipShards,
            badgeCounts,
            discovery?.archiveScope
          )
        );

        forgetRequest();

        // Track return upload (user uploading new data)
        await trackReturnUploadIfApplicable(resultFileHash);

        outcome = 'success';
      } catch (err) {
        // Track cancelled uploads but don't show error
        if (abortControllerRef.current?.signal.aborted) {
          withUpload(uploadId, () => analytics.uploadErrorByCode('UPLOAD_CANCELLED', fileSizeMb));
          outcome = 'cancelled';
          return;
        }

        const errorMessage = err instanceof Error ? err.message : 'Failed to parse ZIP';

        // Extract code from structured error or classify by text
        const errorCode = extractErrorCode(err);

        // Extract warnings and discovery if available
        const warnings = (err as { warnings?: ParseWarning[] }).warnings;
        const discovery = (err as { discovery?: FileDiscovery }).discovery;

        withUpload(uploadId, () =>
          analytics.uploadErrorByCode(errorCode, fileSizeMb, discovery?.format)
        );

        setUploadInfo({
          currentFileName: file.name,
          uploadStatus: 'error',
          uploadError: errorMessage,
          parseWarnings: warnings,
          fileDiscovery: discovery,
        });
        throw err;
      } finally {
        // Every terminal path lands here, including the early cache return, so
        // the bucket distribution covers all uploads and not just slow ones.
        withUpload(uploadId, () =>
          analytics.uploadParseDuration(performance.now() - startTime, outcome)
        );
      }
    },
    [setUploadInfo, t, workerRef, isWorkerReady]
  );

  const abortUpload = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setUploadInfo({ uploadStatus: 'idle', uploadError: null });
    }
  }, [setUploadInfo]);

  return {
    handleZipUpload,
    abortUpload,
    uploadProgress,
    processedCount,
    totalCount,
  };
}
