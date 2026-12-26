import { BADGE_ORDER } from '@/core/badges';
import { namesTruncatedFile } from '@/core/types';
import type { BadgeKey, DateZones, RelationshipSkew } from '@/core/types';
import { datesStale as isDatesStale } from '@/lib/follow-dates';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { useEffect, useMemo, useState } from 'react';

/**
 * Everything `/results` must warn the reader about for this dataset.
 *
 * Independent reasons a badge count can be wrong, all recorded at parse time
 * and read back from the same stored record (alongside the date zones and the
 * stale-dates marker, described on the fields below):
 *
 * - `followRequestsUnreadable` — a follow-requests file was found and could
 *   not be read, so the follow-request counts are short or empty (GH#41).
 * - `unreadableOptionalBadges` — another optional relationship file (such as
 *   close friends or recently unfollowed) was found and could not be read, so
 *   those counts are short or empty (GH#117).
 * - `truncatedRelationshipFile` — a date range chosen when the export was
 *   requested left one of the two required files short, so four counts are
 *   wrong in two directions (`core/badges/index.ts`).
 *
 * They can be true at once and are not alternatives.
 */
export interface UploadCaveats {
  followRequestsUnreadable: boolean;
  unreadableOptionalBadges: readonly BadgeKey[];
  truncatedRelationshipFile: RelationshipSkew;
  /** The file's zones once read; null while loading, on any failure, without a record, or for a pre-PR-2 record. */
  dateZones: DateZones | null;
  /** True only when a record WAS read and has no dateZones. Never true on failure or while loading. */
  datesStale: boolean;
}

/** The caveats plus whether they are the answer yet: the page holds every caveat back until then. */
export interface UploadCaveatsState extends UploadCaveats {
  /** True once this file's read settled, success or failure; false while pending and after a hash change. */
  isRead: boolean;
}

const VALID_BADGES: ReadonlySet<string> = new Set(BADGE_ORDER);
const EMPTY_BADGES: readonly BadgeKey[] = [];

/**
 * Filters a stored badge list against `BADGE_ORDER` and deduplicates it so a
 * corrupt or legacy IndexedDB value can never reach `t('badges.<key>')` and
 * render a raw i18n key on screen.
 */
function normalizeUnreadableBadges(raw: unknown): readonly BadgeKey[] {
  if (!Array.isArray(raw) || raw.length === 0) return EMPTY_BADGES;
  const seen = new Set<BadgeKey>();
  const valid: BadgeKey[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && VALID_BADGES.has(item) && !seen.has(item as BadgeKey)) {
      const badge = item as BadgeKey;
      seen.add(badge);
      valid.push(badge);
    }
  }
  return valid.length > 0 ? valid : EMPTY_BADGES;
}

/**
 * The quiet answer, and the one every failure falls back to.
 *
 * A module constant rather than a fresh object literal so that the common case
 * — no caveats, which is almost every upload — keeps a stable identity across
 * renders instead of invalidating every consumer that depends on it.
 */
const NO_CAVEATS: UploadCaveats = {
  followRequestsUnreadable: false,
  unreadableOptionalBadges: EMPTY_BADGES,
  truncatedRelationshipFile: 'not-applicable',
  dateZones: null,
  datesStale: false,
};

/**
 * Reads this dataset's caveats from storage.
 *
 * Read from IndexedDB rather than from the live parse: `/results` is reached
 * from a stored file hash, and a returning visitor never re-parses at all. The
 * stored record is the only place that outlives the upload, so it is the only
 * place both the fresh and the returning reader can be told the same thing.
 *
 * Every field defaults to quiet and stays there on any failure — a missing record,
 * a record from before the fields existed, or an environment with no
 * IndexedDB. A caveat that appears when nothing is wrong is worse than none at
 * all: it names specific badges as unreliable on a page where every other
 * number is correct.
 *
 * One read for all fields, deliberately. A second hook would be a second
 * `getFileMetadata` call against the same record on every visit to the page,
 * to answer a question the first call already returned.
 */
export function useUploadCaveats(fileHash: string | null): UploadCaveatsState {
  const [caveats, setCaveats] = useState<UploadCaveats>(NO_CAVEATS);
  // The hash whose read has settled. `undefined` until the first one does, so even a null hash
  // starts unread; compared in render, so a new hash is unread in the render it arrives.
  const [readFor, setReadFor] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    if (!fileHash) {
      setCaveats(NO_CAVEATS);
      setReadFor(null);
      return;
    }

    let cancelled = false;
    void indexedDBService
      .getFileMetadata(fileHash)
      .then(record => {
        if (cancelled) return;
        const followRequestsUnreadable = record?.followRequestsUnreadable === true;
        const unreadableOptionalBadges = normalizeUnreadableBadges(
          record?.unreadableOptionalBadges
        );
        // Absent means a record written before the field existed, or before the
        // verdict was widened — either way nothing is known about this parse's
        // skew, which is what `not-applicable` says. `no-skew` would turn a
        // missing field into a clean bill of health for every record in the
        // store that predates 2026-08-19.
        const truncatedRelationshipFile = record?.truncatedRelationshipFile ?? 'not-applicable';
        // The quiet case returns the shared constant rather than an equal-looking
        // literal. `useState` bails out on `Object.is`, so a fresh object here
        // would re-render `/results` on every visit, including the overwhelming
        // majority that have no caveat at all — a cost the boolean hook this
        // replaced did not have.
        // The shared constant covers every case with nothing to render, which
        // now means three verdicts rather than one `null`. Asked through the
        // predicate so the identity-stability trick above keeps working for the
        // quiet majority: `no-skew` and `insufficient-data` must land on
        // NO_CAVEATS too, or `/results` re-renders on every visit again.
        // `dateZones` is the displayability marker: a record without it was
        // stored before zones were kept, so its dates cannot be shown until the
        // file is uploaded again. Asked of a record that was actually read, so a
        // failed or pending read never claims the file is stale.
        const dateZones = record?.dateZones ?? null;
        const datesStale = isDatesStale(record);
        setCaveats(
          !followRequestsUnreadable &&
            unreadableOptionalBadges.length === 0 &&
            !namesTruncatedFile(truncatedRelationshipFile) &&
            dateZones === null &&
            !datesStale
            ? NO_CAVEATS
            : {
                followRequestsUnreadable,
                unreadableOptionalBadges,
                truncatedRelationshipFile,
                dateZones,
                datesStale,
              }
        );
        setReadFor(fileHash);
      })
      .catch(() => {
        if (cancelled) return;
        setCaveats(NO_CAVEATS);
        setReadFor(fileHash);
      });

    return () => {
      cancelled = true;
    };
  }, [fileHash]);

  const isRead = readFor === fileHash;
  // Memoized so the quiet case keeps one identity across renders (the NO_CAVEATS rationale).
  return useMemo(() => ({ ...caveats, isRead }), [caveats, isRead]);
}
