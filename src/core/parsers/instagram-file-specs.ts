/**
 * Instagram Export File Specifications
 * Describes all files we look for in Instagram data export
 */

import { RELATIONSHIP_FORMATS, type BadgeKey, type RelationshipFormat } from '@/core/types';
import { escapeRegExp } from './instagram-utils';

export interface FileSpec {
  name: string;
  description: string;
  required: boolean;
  fileNames: string[];
  propCandidates?: string[];
  /**
   * ParseWarning code emitted when this file is found but its top-level shape
   * matches neither a bare array nor any propCandidate holding one (GH#21).
   * Optional files only — following.json/followers_*.json use dedicated
   * INVALID_FOLLOWING_FORMAT/INVALID_FOLLOWERS_FORMAT codes with severity
   * 'error' instead, since those two are required for badge math.
   */
  driftCode?: string;
  /**
   * ParseWarning code emitted when this file's top level WAS recognized but its
   * records were not — `unresolvedEntries > 0` (GH#21). Deliberately a second
   * code rather than a reuse of `driftCode`: four of the six files that broke in
   * the 2026-08-11 export were plain arrays, so the wrapper parsed and only the
   * records had changed. Collapsing the two would lose the ability to tell
   * Instagram renaming the wrapper from Instagram changing the record.
   *
   * Required files are absent here for the same reason they have no
   * `driftCode`: their codes carry severity 'error' and are raised where the
   * file is parsed, in `instagram.ts` and `instagram-followers.ts`.
   */
  entryDriftCode?: string;
  /**
   * True when this file's entries are worth scoring against
   * `following ∪ followers`. Used only by the membership tiebreak in
   * `instagram-labels.ts`, to identify a localised username label when value
   * shape alone cannot: the label whose values hit that set is the username.
   *
   * The flag selects files that can only *add* hits, never mislead. Restricted
   * profiles and close friends are accounts you follow, so they hit. Dismissed
   * suggestions are **not** — by construction you do not follow them — and are
   * flagged anyway because they contribute few or no hits either way while
   * being entries in the drifted shape. Membership is not implied there; the
   * scoring simply survives their absence from the set.
   *
   * What the flag must keep out is a file whose entries score the *correct*
   * label to zero while noise scores above it. `recently_unfollowed.json` is
   * exactly that: an account you unfollowed is by definition gone from
   * `following.json`, and measured against the real exports its correct label
   * matched 0 of 2 (English) and 0 of 22 (Russian) — enough volume to bury the
   * signal. Pending follow requests are excluded for the same reason: the
   * request was never accepted. Recent ones are a mix, so they stay out too.
   */
  impliesKnownAccount?: boolean;
  /**
   * True for the files that list follow requests you sent. One of them present
   * and unreadable empties or shortens a request badge, and the page must say so
   * (GH#41). Declared on the spec so that `parseOptionalFiles` folds over the
   * set rather than naming two results by hand.
   */
  holdsFollowRequests?: boolean;
  /**
   * Badge fed by this file (GH#117). Declared on the spec so `parseOptionalFiles`
   * derives unreadable non-request optional badges from the spec table rather
   * than naming results by hand — keeping any future optional file from
   * silently dropping off the results-page caveat.
   */
  badgeKey?: BadgeKey;
}

/**
 * All expected files in Instagram data export
 * Ordered by importance (required first)
 */
export const FILE_SPECS: FileSpec[] = [
  {
    name: 'following.json',
    description: 'Accounts you follow — required for unfollower detection',
    required: true,
    fileNames: ['following.json'],
    propCandidates: ['relationships_following'],
    badgeKey: 'following',
  },
  {
    name: 'followers_*.json',
    description: 'Accounts that follow you — required for mutual detection',
    required: true,
    fileNames: ['followers_1.json', 'followers_2.json', 'followers_3.json'],
    propCandidates: ['relationships_followers'],
    badgeKey: 'followers',
  },
  {
    name: 'pending_follow_requests.json',
    description: 'Outgoing follow requests still pending',
    required: false,
    fileNames: ['pending_follow_requests.json'],
    propCandidates: ['relationships_follow_requests_sent'],
    driftCode: 'INVALID_PENDING_FORMAT',
    entryDriftCode: 'UNRESOLVED_ENTRIES_PENDING',
    holdsFollowRequests: true,
    badgeKey: 'pending',
  },
  {
    name: 'restricted_profiles.json',
    description: 'Accounts you have restricted',
    required: false,
    fileNames: ['restricted_profiles.json'],
    propCandidates: ['relationships_restricted_users'],
    driftCode: 'INVALID_RESTRICTED_FORMAT',
    entryDriftCode: 'UNRESOLVED_ENTRIES_RESTRICTED',
    impliesKnownAccount: true,
    badgeKey: 'restricted',
  },
  {
    name: 'close_friends.json',
    description: 'Your close friends list',
    required: false,
    fileNames: ['close_friends.json', 'friends.json'],
    propCandidates: ['relationships_close_friends'],
    driftCode: 'INVALID_CLOSE_FRIENDS_FORMAT',
    entryDriftCode: 'UNRESOLVED_ENTRIES_CLOSE_FRIENDS',
    impliesKnownAccount: true,
    badgeKey: 'close',
  },
  {
    name: 'recently_unfollowed.json',
    description: 'Accounts you recently unfollowed',
    required: false,
    fileNames: [
      'recently_unfollowed_profiles.json',
      'recently_unfollowed.json',
      'unfollowed_profiles.json',
    ],
    propCandidates: ['relationships_unfollowed_users'],
    driftCode: 'INVALID_UNFOLLOWED_FORMAT',
    entryDriftCode: 'UNRESOLVED_ENTRIES_UNFOLLOWED',
    badgeKey: 'unfollowed',
  },
  {
    name: 'dismissed_suggestions.json',
    description: 'Suggested accounts you dismissed',
    required: false,
    fileNames: ['removed_suggestions.json', 'dismissed_suggestions.json'],
    propCandidates: ['relationships_dismissed_suggested_users'],
    driftCode: 'INVALID_DISMISSED_FORMAT',
    entryDriftCode: 'UNRESOLVED_ENTRIES_DISMISSED',
    impliesKnownAccount: true,
    badgeKey: 'dismissed',
  },
];

/**
 * Recent follow requests (not in main FILE_SPECS for historical reasons).
 *
 * "Permanent" is Meta's JSON key, not the meaning: the file is titled "Recent
 * follow requests", and in real exports most of its entries are also in
 * `following` (GH#406).
 */
export const PERMANENT_REQUESTS_SPEC: FileSpec = {
  name: 'permanent_follow_requests.json',
  description: 'Follow requests you sent recently, accepted or not',
  required: false,
  fileNames: ['recent_follow_requests.json', 'permanent_follow_requests.json'],
  propCandidates: [
    'relationships_permanent_follow_requests',
    'relationships_follow_requests_permanent',
  ],
  driftCode: 'INVALID_PERMANENT_FORMAT',
  entryDriftCode: 'UNRESOLVED_ENTRIES_PERMANENT',
  holdsFollowRequests: true,
  badgeKey: 'permanent',
};

/**
 * Every drift code any optional spec can emit — both the file-level
 * `driftCode` and the entry-level `entryDriftCode` — derived rather than
 * restated.
 *
 * The consumer is `useFileUpload`, which reports optional-file drift to
 * analytics — that event is the only detection surface these warnings have, since
 * severity `'warning'` is rendered nowhere. Deriving the set here means adding a
 * seventh optional file wires its reporting automatically; a
 * hardcoded list in the hook would leave the new file silently unmeasured, which
 * is the exact failure mode GH#21 is about. The two kinds share one set because
 * they share one consumer; they stay separate codes so the event can still say
 * which of the two failures happened.
 */
export const OPTIONAL_FILE_DRIFT_CODES: ReadonlySet<string> = new Set(
  [...FILE_SPECS, PERMANENT_REQUESTS_SPEC]
    .flatMap(spec => [spec.driftCode, spec.entryDriftCode])
    .filter((code): code is string => code !== undefined)
);

/**
 * The markups a relationship file can be written in, as a regex alternation.
 *
 * One home for a fact the HTML work otherwise spelled out in three syntaxes
 * across three files. Widening the set has to be one edit, because every miss
 * is silent and each is silent differently: miss `RELEVANT_FILE_PATTERN` and
 * `openZipArchive` keeps no object for the entry, so the parser reports the
 * file MISSING rather than failing; miss `RELATIONSHIP_FILE` and the archive is
 * handed the wrong diagnostic code; miss a followers glob and a shard vanishes
 * from a required list.
 *
 * `htmlTwin` below is deliberately NOT derived from this: it maps one name to
 * one other name, which a set of alternatives cannot express.
 *
 * Non-capturing on purpose. Every consumer either `.test()`s the pattern or
 * hands it to `archive.find`, and the one that reads the extension back names
 * its own group — so no caller's group indices depend on how many alternatives
 * are spelled out here, and adding one cannot silently shift them.
 */
export const RELATIONSHIP_EXTENSIONS = `(?:${RELATIONSHIP_FORMATS.join('|')})`;

/** The extension alone, for reading one name's format rather than matching it. */
const RELATIONSHIP_EXTENSION = new RegExp(`\\.(?<ext>${RELATIONSHIP_EXTENSIONS})$`, 'i');

/**
 * Which markup this file name says it is written in, or `null` for a name that
 * is not a relationship file at all.
 *
 * The single dispatch point, and the reason it is a function rather than a
 * comparison at each call site: a caller that asks "is it html?" has silently
 * decided what everything else is. Adding a format here is a compile error at
 * `parseRelationshipFile`'s switch, which is where the decision belongs.
 */
export function relationshipFormatOf(fileName: string): RelationshipFormat | null {
  const ext = RELATIONSHIP_EXTENSION.exec(fileName)?.groups?.ext?.toLowerCase();
  return RELATIONSHIP_FORMATS.find(format => format === ext) ?? null;
}

/**
 * A relationship file's name without its directory or its format — what
 * `connections/followers_and_following/followers_1.json` and
 * `followers_and_following/followers_1.html` have in common, and the key under
 * which they are the same shard written twice.
 *
 * The directory is stripped, and that is the whole of GH#160. Keeping it made
 * the twin rule dedupe only *within* a base path, so a half-merged archive —
 * one holding both of Instagram's folder layouts — kept both copies, read both
 * and unioned them: the union of two snapshots taken weeks apart contains
 * people who have since unfollowed, deflating `notFollowingBack` and inflating
 * `mutuals` with no warning attached. The rule was right; its key was one level
 * too specific.
 *
 * Lowercased, because the pattern that found them is case-insensitive and two
 * spellings of one shard are not two shards.
 */
export function relationshipFileBase(fileName: string): string {
  const afterLastSlash = fileName.slice(fileName.lastIndexOf('/') + 1);
  return afterLastSlash.replace(RELATIONSHIP_EXTENSION, '').toLowerCase();
}

/**
 * The same file's name in an HTML export.
 *
 * Derived rather than listed, on a measurement: the nine relationship files of
 * `raw/real/2026-08-11-en-html-x9g96b0A` are each the JSON name with the
 * extension swapped — `close_friends.html`, `recently_unfollowed_profiles.html`,
 * `recent_follow_requests.html` and the rest. Not one base name differs, and the
 * folder layout is the same `connections/followers_and_following`.
 *
 * A second hand-written `htmlFileNames` beside `fileNames` would restate nine
 * facts that already have a home, and the two lists would disagree the first
 * time either changed. Stating it once means an alternative added to
 * `fileNames` — the way `friends.json` sits beside `close_friends.json` — is
 * covered on both sides without anyone remembering to do it twice.
 *
 * Case-insensitive because the pattern below is, and a `.JSON` alternative that
 * silently produced `.JSON.html` would be findable in neither format.
 */
export function htmlTwin(fileName: string): string {
  return fileName.replace(/\.json$/i, '.html');
}

/**
 * Common base paths where Instagram data might be located
 */
export const BASE_PATH_CANDIDATES = [
  'connections/followers_and_following',
  'followers_and_following',
];

/**
 * The entry names `openZipArchive` must keep an object for. Everything else is
 * listed by name and then discarded.
 *
 * Derived, for the same reason `OPTIONAL_FILE_DRIFT_CODES` is: a spec gaining a
 * `fileNames` alternative that this pattern did not cover would make that file
 * unfindable, and the parser would report it missing — a silent wrong answer,
 * not a crash. Deriving it means the two cannot disagree.
 *
 * Why it exists at all is a measurement, owned by `openZipArchive`'s `keep`
 * param doc in `zip-archive.ts` — link there rather than restate the numbers.
 * In short: an "All of your information" export from a decade-old account
 * carries tens of thousands of media files; the parser reads about a dozen of
 * them, and keeping a zip.js entry object per discarded file is not free.
 *
 * Followers is a regex rather than its `fileNames`, and deliberately wider than
 * that list: `instagram-followers.ts` looks up `followers_.*\.json`, so an
 * export sharded into `followers_4.json` and beyond is read today and must
 * keep being read.
 *
 * Both extensions, because both are readable. An entry this pattern does not
 * name keeps no object, so the parser cannot open it however correctly
 * everything downstream is written — it reports the file MISSING, which is a
 * silent wrong answer rather than a crash. That makes this the first seam an
 * HTML export passes through, and the reason it is widened before anything that
 * reads one.
 */
const KEPT_FILE_NAMES = [...FILE_SPECS, PERMANENT_REQUESTS_SPEC]
  .filter(spec => spec.name !== 'followers_*.json')
  .flatMap(spec => spec.fileNames)
  .flatMap(name => [name, htmlTwin(name)])
  .map(escapeRegExp);

export const RELEVANT_FILE_PATTERN = new RegExp(
  `(^|/)(followers_[^/]*\\.${RELATIONSHIP_EXTENSIONS}|${KEPT_FILE_NAMES.join('|')})$`,
  'i'
);
