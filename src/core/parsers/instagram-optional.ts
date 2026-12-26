/**
 * Instagram Optional File Parser
 * Handles parsing of optional relationship files (pending, restricted, close friends, etc.)
 */

import type { BadgeKey, FileExpectation, LabelResolutionMode, ParseWarning } from '@/core/types';
import { FILE_SPECS, PERMANENT_REQUESTS_SPEC, type FileSpec } from './instagram-file-specs';
import { resolveUsernameLabelWithMode } from './instagram-labels';
import {
  UNREADABLE_ENTRIES_FIX,
  describeUnreadableEntries,
  resolveEntries,
  resolveEntryList,
} from './instagram-utils';

export interface OptionalFileResult {
  map: Map<string, number>;
  found: boolean;
  path?: string;
  count: number;
  /**
   * False when the file was found but its top-level shape matched neither a
   * bare array nor any propCandidate holding one (GH#21). Defaults to true
   * when the file is absent — there's no shape to judge — and when a
   * recognized shape happens to be genuinely empty.
   */
  formatValid: boolean;
  /**
   * Entries whose shape was recognized at the file level but whose username
   * could not be read (GH#21 Task 1). `count: 0` on its own cannot tell a
   * genuinely empty file from one whose every record drifted — this is the
   * number that can, and the entry-level diagnostics build on it.
   */
  unresolvedEntries: number;
  rawCount: number;
}

export interface OptionalFilesParsed {
  pendingResult: OptionalFileResult;
  permanentResult: OptionalFileResult;
  restrictedResult: OptionalFileResult;
  closeFriendsResult: OptionalFileResult;
  unfollowedResult: OptionalFileResult;
  dismissedResult: OptionalFileResult;
  fileExpectations: FileExpectation[];
  warnings: ParseWarning[];
  /** How the username label was resolved for this archive (GH#21 Task 5). */
  labelResolutionMode: LabelResolutionMode;
  /**
   * True when `pending_follow_requests.json` or the permanent-requests file was
   * found and could not be read (GH#41). See `followRequestsUnreadable` on
   * `ParseResult` for what depends on it.
   */
  followRequestsUnreadable: boolean;
  /**
   * Non-request optional badges whose file was found and could not be read
   * (GH#117). Disjoint from `followRequestsUnreadable`, which covers `pending`
   * and `permanent`.
   */
  unreadableOptionalBadges: BadgeKey[];
}

/**
 * Reads one relationship file by candidate path, in whichever markup it is
 * written in — the caller expands each name to its HTML twin. Named for the
 * file rather than for JSON because it stopped being JSON-only, and this type
 * is the only formal description of that seam.
 */
type ReadRelationshipFile = (patterns: string[]) => Promise<{ data: unknown; path: string } | null>;

/**
 * One optional file after reading and top-level shape resolution, but before
 * its entries are read.
 *
 * Reading and mapping are separate passes because the username label is
 * resolved from the whole archive at once, not per file — see
 * `instagram-labels.ts`. Pooling is **defensive**, not a fix for a known
 * failure: measured per file, all six optional files in both August archives
 * resolve standalone, single-record ones included. It protects the case a
 * small file cannot survive — a display name that is itself username-shaped,
 * leaving one record scoring 1/1 against 1/1 with nothing to separate them.
 */
interface ReadOptionalFile {
  found: boolean;
  path?: string;
  /** `null` means the top-level shape was not recognized. */
  entries: unknown[] | null;
}

/** Read a single optional file and resolve its top level, nothing more. */
async function readOptionalFile(
  spec: FileSpec,
  readFirstExistingJson: (fileNames: string[]) => Promise<{ data: unknown; path: string } | null>
): Promise<ReadOptionalFile> {
  const result = await readFirstExistingJson(spec.fileNames);
  if (!result) return { found: false, entries: null };

  // A genuinely empty array resolves to `[]`; only an unrecognized shape
  // resolves to `null` — see instagram-format-drift.ts fixtures.
  return {
    found: true,
    path: result.path,
    entries: resolveEntryList(result.data, spec.propCandidates),
  };
}

/** Map one already-read file's entries using the archive-wide username label. */
function toOptionalFileResult(
  file: ReadOptionalFile,
  usernameLabel: string | null
): OptionalFileResult {
  if (!file.found) {
    return {
      map: new Map(),
      found: false,
      count: 0,
      formatValid: true,
      unresolvedEntries: 0,
      rawCount: 0,
    };
  }

  if (file.entries === null) {
    return {
      map: new Map(),
      found: true,
      path: file.path,
      count: 0,
      formatValid: false,
      unresolvedEntries: 0,
      rawCount: 0,
    };
  }

  const resolved = resolveEntries(file.entries, usernameLabel);
  const map = new Map(resolved.items.map(item => [item.username, item.timestamp ?? 0] as const));

  return {
    map,
    found: true,
    path: file.path,
    count: map.size,
    formatValid: true,
    unresolvedEntries: resolved.unresolved,
    rawCount: file.entries.length,
  };
}

/**
 * Parse all optional relationship files from ZIP.
 *
 * `readKnownUsernames` yields `following ∪ followers`, already normalised. It
 * feeds only the membership tiebreak that identifies a localised username label
 * when value shape cannot (see `instagram-labels.ts`), so it is a thunk the
 * tiebreak calls rather than a set built for every parse — the union spans the
 * only two files that reach 1M accounts, and no archive measured so far gets
 * far enough down the resolver to read it. It defaults to empty, which leaves
 * the tiebreak inert rather than crashing or guessing — the right behaviour
 * when `following.json` is missing or its own shape drifted.
 */
export async function parseOptionalFiles(
  baseCandidates: string[],
  readRelationshipFile: ReadRelationshipFile,
  readKnownUsernames: () => ReadonlySet<string> = () => new Set()
): Promise<OptionalFilesParsed> {
  const readFirstExistingJson = async (
    fileNames: string[]
  ): Promise<{ data: unknown; path: string } | null> => {
    for (const name of fileNames) {
      const result = await readRelationshipFile(
        baseCandidates.map(b => `${b}/${name}`).concat([name])
      );
      if (result) return result;
    }
    return null;
  };

  const optionalSpecs = FILE_SPECS.slice(2); // Skip following and followers
  // Permanent-requests is a separate spec for historical reasons, but carries
  // the same entries and must contribute to the same label pool. `readFiles`
  // is index-aligned to this array below, and the tiebreak filter depends on
  // that alignment.
  const specs = [...optionalSpecs, PERMANENT_REQUESTS_SPEC];

  // Pass 1: read every optional file and resolve its top-level shape.
  const readFiles = await Promise.all(
    specs.map(spec => readOptionalFile(spec, readFirstExistingJson))
  );

  // Resolve the username label once, over every entry in the archive. Doing it
  // per file would leave the single-record files unreadable, and doing it
  // seven times would be seven chances to disagree.
  //
  // `custom_lists.json` also carries label_values and would pollute this pool
  // with a different label set. It stays out as a consequence of not being in
  // FILE_SPECS, not because anything filters it — adding it to the specs for
  // some unrelated reason would silently drag it in here too.
  const { label: usernameLabel, mode: labelResolutionMode } = resolveUsernameLabelWithMode(
    readFiles.flatMap(file => file.entries ?? []),
    {
      tiebreakEntries: readFiles.flatMap((file, index) =>
        specs[index]?.impliesKnownAccount === true ? (file.entries ?? []) : []
      ),
      knownUsernames: readKnownUsernames,
    }
  );

  // Pass 2: map each file's entries with that label.
  const optionalResults = readFiles.map(file => toOptionalFileResult(file, usernameLabel));

  const emptyResult: OptionalFileResult = {
    map: new Map<string, number>(),
    found: false,
    count: 0,
    formatValid: true,
    unresolvedEntries: 0,
    rawCount: 0,
  };
  const pendingResult = optionalResults[0] ?? emptyResult;
  const restrictedResult = optionalResults[1] ?? emptyResult;
  const closeFriendsResult = optionalResults[2] ?? emptyResult;
  const unfollowedResult = optionalResults[3] ?? emptyResult;
  const dismissedResult = optionalResults[4] ?? emptyResult;
  const permanentResult = optionalResults[optionalSpecs.length] ?? emptyResult;

  // GH#41. A request file that was found and not understood must not read as "you
  // have no pending requests". `optionalResults` is index-aligned to `specs`, the
  // same alignment the tiebreak pool above relies on.
  //
  // Both failure shapes count, for the same reason `instagram.ts` gates the
  // required files on both: the wrapper was not recognised (nothing to count,
  // so `unresolvedEntries` stays 0), or the wrapper was fine and the records
  // inside it drifted. They produce one outcome — an empty map — so they make
  // one flag.
  //
  // `formatValid` defaults to true for an absent file, so a user with no
  // pending requests (most users) reads as false here rather than raising a
  // caveat nobody can act on.
  const followRequestsUnreadable = optionalResults.some(
    (result, index) =>
      specs[index]?.holdsFollowRequests === true &&
      (!result.formatValid || result.unresolvedEntries > 0)
  );

  // GH#117. Non-request optional files (restricted, close, unfollowed,
  // dismissed) do not set `followRequestsUnreadable`, so without this list a
  // drift or archive-wide label failure silently empties their badges while
  // severity 'warning' reaches no screen. Derived from `specs` (the same
  // index alignment the request flag relies on) so a future optional file
  // cannot inherit the hole.
  const unreadableOptionalBadges: BadgeKey[] = optionalResults.flatMap((result, index) => {
    const spec = specs[index];
    return spec?.badgeKey &&
      spec.holdsFollowRequests !== true &&
      (!result.formatValid || result.unresolvedEntries > 0)
      ? [spec.badgeKey]
      : [];
  });

  // Build file expectations and drift warnings for optional files.
  //
  // Severity 'warning', not 'error': optional-file drift costs one badge
  // without inverting the core following/followers math, so failing the
  // whole upload is disproportionate (GH#21).
  //
  // Each spec carries its own driftCode and entryDriftCode
  // (instagram-file-specs.ts) so a consumer can tell which file drifted, and how,
  // without parsing the message text.
  //
  // `specs` rather than `optionalSpecs`: permanent-requests was parsed and
  // warned about but never appended to fileExpectations, so nothing downstream
  // could report on it. Walking the same array the read pass walked is what keeps
  // a seventh file from inheriting that hole.
  const fileExpectations: FileExpectation[] = [];
  const warnings: ParseWarning[] = [];
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i]!;
    const result = optionalResults[i]!;
    fileExpectations.push({
      name: spec.name,
      description: spec.description,
      required: false,
      found: result.found,
      itemCount: result.count,
      foundPath: result.path,
      unreadableItemCount: result.unresolvedEntries,
      formatUnreadable: result.found && !result.formatValid,
    });
    if (result.found && !result.formatValid && spec.driftCode) {
      warnings.push({
        code: spec.driftCode,
        message: `${spec.name} was found, but its structure is not recognized — Instagram may have changed this file's format.`,
        severity: 'warning',
      });
    }
    // Deliberately not an `else`: the two are exclusive today only because an
    // unrecognized top level yields no entries to count. Keeping them
    // independent means the day that stops being true, both fire.
    if (result.unresolvedEntries > 0 && spec.entryDriftCode) {
      warnings.push({
        code: spec.entryDriftCode,
        message: describeUnreadableEntries(
          spec.name,
          result.unresolvedEntries,
          result.count,
          result.rawCount
        ),
        severity: 'warning',
        fix: UNREADABLE_ENTRIES_FIX,
      });
    }
  }

  return {
    pendingResult,
    permanentResult,
    restrictedResult,
    closeFriendsResult,
    unfollowedResult,
    dismissedResult,
    fileExpectations,
    warnings,
    labelResolutionMode,
    followRequestsUnreadable,
    unreadableOptionalBadges,
  };
}
