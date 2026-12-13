import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { DateZones, RelationshipSkew } from '@/core/types';
import { useProExport } from '@/hooks/useProExport';
import {
  formatLocalDayKey,
  marksDB,
  normalizeHandle,
  type CleanupMarkRecord,
  type CleanupMarkState,
} from '@/lib/cleanup/marks-db';
import { isEmbeddedInAppBrowser, isIOSDevice } from '@/lib/cleanup/platform-notices';
import {
  computeDailyQuotaSnapshot,
  countUnfollowedToday,
  evaluateUnfollowAttempt,
  isYoungAccountFromEarliestFollow,
  type DailyQuotaSnapshot,
} from '@/lib/cleanup/quota';
import {
  buildOrderedQueueCandidates,
  findEarliestTimestamp,
  findIndicesForUsernames,
} from '@/lib/cleanup/username-index';
import type { StringColumnReader } from '@/lib/indexeddb/bitset';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { openProSheet } from '@/lib/pro/pro-sheet-opener';
import { cleanupTelemetry, type CleanupSessionCounts } from '@/lib/stats/cleanup-events';
import { currentFilterSessionId } from '@/lib/stats/filter-session';

export type CleanupAction = CleanupMarkState | 'later';
export type CleanupTriggerSource = 'queue' | 'list';

export interface QueueCandidateItem {
  index: number;
  username: string;
  followedAtSeconds: number | null;
}

export interface PendingReturnTarget {
  username: string;
  source: CleanupTriggerSource;
}

export interface UseCleanupQueueOptions {
  fileHash: string;
  enabled: boolean;
  truncatedRelationshipFile: RelationshipSkew;
  dateZones: DateZones | null;
}

export interface CleanupCountsByState {
  unfollowed: number;
  kept: number;
  gone: number;
  total: number;
}

export interface CleanupPlatformNotices {
  showInAppBrowser: boolean;
  dismissInAppBrowser: () => void;
  showIosStorage: boolean;
  dismissIosStorage: () => void;
}

export interface UseCleanupQueueResult {
  isReady: boolean;
  marks: ReadonlyMap<string, CleanupMarkRecord>;
  markedIndices: ReadonlySet<number>;
  countsByState: CleanupCountsByState;
  hideProcessed: boolean;
  setHideProcessed: (next: boolean) => void;
  quota: DailyQuotaSnapshot;
  queueTotal: number;
  queueProcessedCount: number;
  currentCandidate: QueueCandidateItem | null;
  lastMarkedUsername: string | null;
  isExpanded: boolean;
  setIsExpanded: (next: boolean) => void;
  stoppedForToday: boolean;
  quotaGateDismissed: boolean;
  stopForToday: () => void;
  resumeToday: () => void;
  pendingReturn: PendingReturnTarget | null;
  dismissReturn: () => void;
  pacePromptTarget: { username: string; source: CleanupTriggerSource } | null;
  confirmAbovePace: () => Promise<void>;
  cancelAbovePace: () => void;
  notifyProfileOpened: (username: string, source: CleanupTriggerSource) => void;
  applyAction: (
    username: string,
    action: CleanupAction,
    source: CleanupTriggerSource
  ) => Promise<'applied' | 'blocked_quota' | 'prompt_pace'>;
  undoMark: (username: string) => Promise<void>;
  notices: CleanupPlatformNotices;
}

interface OrderedCandidate {
  index: number;
  followedAtSeconds: number | null;
}

interface ArmedReturnState {
  username: string;
  source: CleanupTriggerSource;
  sawHidden: boolean;
  sawBlur: boolean;
}

interface LoadedCleanupState {
  marks: Map<string, CleanupMarkRecord>;
  knownIndices: Map<string, number>;
  orderedCandidates: OrderedCandidate[];
  reader: StringColumnReader | null;
  earliestFollowSeconds: number | null;
}

const INAPP_NOTICE_DISMISSED_KEY = 'su-cleanup-notice-inapp-dismissed';
const IOS_NOTICE_DISMISSED_KEY = 'su-cleanup-notice-ios-dismissed';
const STOPPED_DAY_KEY = 'su-cleanup-stopped-day';
const ABOVE_PACE_DAY_KEY = 'su-cleanup-above-pace-day';
const HIDDEN_CHECKPOINT_MS = 60_000;

const EMPTY_MARKS: ReadonlyMap<string, CleanupMarkRecord> = new Map();
const EMPTY_INDICES: ReadonlyMap<string, number> = new Map();
const EMPTY_CANDIDATES: readonly OrderedCandidate[] = [];

function freshSessionCounts(): CleanupSessionCounts {
  return {
    unfollowed: 0,
    kept: 0,
    gone: 0,
    later: 0,
    fromQueue: 0,
    fromList: 0,
  };
}

function readStorageItem(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorageItem(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage refused: keep state in memory for this tab session.
  }
}

function removeStorageItem(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage refused: ignore.
  }
}

function msUntilNextLocalMidnight(nowMs: number): number {
  const now = new Date(nowMs);
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 50);
  return Math.max(1000, nextMidnight.getTime() - nowMs);
}

async function loadCleanupData(fileHash: string): Promise<LoadedCleanupState> {
  const [loadedMarks, nfbBitset, reader, followingDates] = await Promise.all([
    marksDB.getAllMarks(),
    indexedDBService.getBadgeBitset(fileHash, 'notFollowingBack'),
    indexedDBService.getUsernameReader(fileHash),
    indexedDBService.getDateColumn(fileHash, 'following'),
  ]);

  const nfbIndices = nfbBitset ? nfbBitset.toIndices() : [];
  const orderedCandidates = buildOrderedQueueCandidates(nfbIndices, followingDates);
  const knownIndices =
    reader && loadedMarks.size > 0
      ? findIndicesForUsernames(reader, new Set(loadedMarks.keys()))
      : new Map<string, number>();
  const earliestFollowSeconds = findEarliestTimestamp(followingDates);

  return {
    marks: loadedMarks,
    knownIndices,
    orderedCandidates,
    reader,
    earliestFollowSeconds,
  };
}

function deriveMarkedSummary(
  marks: ReadonlyMap<string, CleanupMarkRecord>,
  knownIndices: ReadonlyMap<string, number>
): { markedIndices: ReadonlySet<number>; countsByState: CleanupCountsByState } {
  const indices = new Set<number>();
  let unfollowed = 0;
  let kept = 0;
  let gone = 0;

  for (const [username, record] of marks) {
    const idx = knownIndices.get(username);
    if (idx === undefined) continue;
    indices.add(idx);
    if (record.state === 'unfollowed') unfollowed++;
    else if (record.state === 'kept') kept++;
    else if (record.state === 'gone') gone++;
  }

  return {
    markedIndices: indices,
    countsByState: { unfollowed, kept, gone, total: indices.size },
  };
}

function countProcessedInQueue(
  orderedCandidates: readonly OrderedCandidate[],
  markedIndices: ReadonlySet<number>
): number {
  let count = 0;
  for (let i = 0; i < orderedCandidates.length; i++) {
    if (markedIndices.has(orderedCandidates[i]!.index)) {
      count++;
    }
  }
  return count;
}

function pickNextCandidate(
  orderedCandidates: readonly OrderedCandidate[],
  markedIndices: ReadonlySet<number>,
  laterWeights: ReadonlyMap<number, number>,
  reader: StringColumnReader | null,
  hasFollowingZone: boolean
): QueueCandidateItem | null {
  if (!reader || orderedCandidates.length === 0) return null;

  let winner: OrderedCandidate | null = null;
  let winnerWeight = Number.POSITIVE_INFINITY;

  for (let i = 0; i < orderedCandidates.length; i++) {
    const candidate = orderedCandidates[i]!;
    if (markedIndices.has(candidate.index)) continue;

    const weight = laterWeights.get(candidate.index) ?? 0;
    if (weight === 0) {
      winner = candidate;
      break;
    }
    if (weight < winnerWeight) {
      winner = candidate;
      winnerWeight = weight;
    }
  }

  if (!winner) return null;

  return {
    index: winner.index,
    username: reader.get(winner.index),
    followedAtSeconds: hasFollowingZone ? winner.followedAtSeconds : null,
  };
}

function resolveUsernameIndex(
  normalized: string,
  knownIndices: ReadonlyMap<string, number>,
  reader: StringColumnReader | null,
  currentCandidate: QueueCandidateItem | null
): number | undefined {
  if (currentCandidate && normalizeHandle(currentCandidate.username) === normalized) {
    return currentCandidate.index;
  }
  const cached = knownIndices.get(normalized);
  if (cached !== undefined) return cached;
  if (!reader) return undefined;
  return findIndicesForUsernames(reader, new Set([normalized])).get(normalized);
}

function recordSessionAction(
  counts: CleanupSessionCounts,
  action: CleanupAction,
  source: CleanupTriggerSource
): void {
  if (action === 'unfollowed') counts.unfollowed += 1;
  else if (action === 'kept') counts.kept += 1;
  else if (action === 'gone') counts.gone += 1;
  else counts.later += 1;

  if (source === 'queue') counts.fromQueue += 1;
  else counts.fromList += 1;
}

function flushSignature(counts: CleanupSessionCounts): string {
  return `${counts.unfollowed}:${counts.kept}:${counts.gone}:${counts.later}:${counts.fromQueue}:${counts.fromList}`;
}

export function useCleanupQueue({
  fileHash,
  enabled,
  truncatedRelationshipFile,
  dateZones,
}: UseCleanupQueueOptions): UseCleanupQueueResult {
  const { isUnlocked: isPro } = useProExport();
  const isActive = enabled && Boolean(fileHash) && typeof indexedDB !== 'undefined';

  const [isReady, setIsReady] = useState(false);
  const [dayKey, setDayKey] = useState<string>(() => formatLocalDayKey(Date.now()));
  const [marks, setMarks] = useState<ReadonlyMap<string, CleanupMarkRecord>>(EMPTY_MARKS);
  const [knownIndices, setKnownIndices] = useState<ReadonlyMap<string, number>>(EMPTY_INDICES);
  const [orderedCandidates, setOrderedCandidates] =
    useState<readonly OrderedCandidate[]>(EMPTY_CANDIDATES);
  const [reader, setReader] = useState<StringColumnReader | null>(null);
  const [earliestFollowSeconds, setEarliestFollowSeconds] = useState<number | null>(null);
  const [laterWeights, setLaterWeights] = useState<ReadonlyMap<number, number>>(new Map());
  const [hideProcessed, setHideProcessed] = useState(true);
  const [isExpanded, setIsExpanded] = useState(false);
  const [stoppedForToday, setStoppedForToday] = useState(false);
  const [quotaGateDismissed, setQuotaGateDismissed] = useState(false);
  const [lastMarkedUsername, setLastMarkedUsername] = useState<string | null>(null);
  const [pendingReturn, setPendingReturn] = useState<PendingReturnTarget | null>(null);
  const [pacePromptTarget, setPacePromptTarget] = useState<{
    username: string;
    source: CleanupTriggerSource;
  } | null>(null);
  const [showInAppBrowser, setShowInAppBrowser] = useState(false);
  const [showIosStorage, setShowIosStorage] = useState(false);

  // Refs prevent stale closures across rapid sequential actions and event listeners.
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const marksRef = useRef<ReadonlyMap<string, CleanupMarkRecord>>(marks);
  const knownIndicesRef = useRef<ReadonlyMap<string, number>>(knownIndices);
  const readerRef = useRef<StringColumnReader | null>(reader);
  const isProRef = useRef(isPro);
  isProRef.current = isPro;
  const confirmedAbovePaceDayRef = useRef<string | null>(null);
  const quotaReachedEmittedRef = useRef(false);
  const laterSeqRef = useRef(0);
  const armedReturnRef = useRef<ArmedReturnState | null>(null);
  const pacePromptRef = useRef<{ username: string; source: CleanupTriggerSource } | null>(null);
  const currentCandidateRef = useRef<QueueCandidateItem | null>(null);
  const quotaRef = useRef<DailyQuotaSnapshot | null>(null);

  // Telemetry accumulator refs (cumulative per visit, zero usernames).
  const sessionCountsRef = useRef<CleanupSessionCounts>(freshSessionCounts());
  const visitIdRef = useRef('');
  const flushSeqRef = useRef(0);
  const lastFlushSigRef = useRef<string | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const lastHiddenFlushAtRef = useRef<number | null>(null);

  const hasFollowingZone = dateZones?.following !== undefined;
  const effectiveEarliestFollow = hasFollowingZone ? earliestFollowSeconds : null;

  const isYoungAccount = useMemo(
    () =>
      isYoungAccountFromEarliestFollow({
        earliestFollowSeconds: effectiveEarliestFollow,
        truncatedRelationshipFile,
      }),
    [effectiveEarliestFollow, truncatedRelationshipFile]
  );
  const isYoungAccountRef = useRef(isYoungAccount);
  isYoungAccountRef.current = isYoungAccount;

  const quota = useMemo(
    () =>
      computeDailyQuotaSnapshot({
        marks,
        isPro,
        isYoungAccount,
        todayKey: dayKey,
      }),
    [marks, isPro, isYoungAccount, dayKey]
  );
  quotaRef.current = quota;

  const { markedIndices, countsByState } = useMemo(
    () => deriveMarkedSummary(marks, knownIndices),
    [marks, knownIndices]
  );

  const queueTotal = orderedCandidates.length;
  const queueProcessedCount = useMemo(
    () => countProcessedInQueue(orderedCandidates, markedIndices),
    [orderedCandidates, markedIndices]
  );

  const currentCandidate = useMemo(
    () =>
      pickNextCandidate(orderedCandidates, markedIndices, laterWeights, reader, hasFollowingZone),
    [orderedCandidates, markedIndices, laterWeights, reader, hasFollowingZone]
  );
  currentCandidateRef.current = currentCandidate;

  useEffect(() => {
    if (!quota.isFreeQuotaReached) {
      setQuotaGateDismissed(false);
    }
  }, [quota.isFreeQuotaReached]);

  // Roll over daily quota and "stopped for today" state automatically when local
  // midnight passes in an open tab (scheduled timer + wake-up check on focus/visibility).
  useEffect(() => {
    if (!isActive || typeof window === 'undefined') return;

    const syncDay = (): void => {
      const current = formatLocalDayKey(Date.now());
      setDayKey(prev => (prev === current ? prev : current));
    };

    const timeoutId = window.setTimeout(syncDay, msUntilNextLocalMidnight(Date.now()));
    const handleWake = (): void => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
        syncDay();
      }
    };

    document.addEventListener('visibilitychange', handleWake);
    window.addEventListener('focus', handleWake);
    return () => {
      window.clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', handleWake);
      window.removeEventListener('focus', handleWake);
    };
  }, [isActive, dayKey]);

  const prevDayKeyRef = useRef(dayKey);
  useEffect(() => {
    if (prevDayKeyRef.current === dayKey) return;
    prevDayKeyRef.current = dayKey;
    quotaReachedEmittedRef.current = false;
    setStoppedForToday(marksRef.current.size > 0 && readStorageItem(STOPPED_DAY_KEY) === dayKey);
    setQuotaGateDismissed(false);
  }, [dayKey]);

  // Detect platform notices client-side only to avoid SSR hydration mismatches.
  useEffect(() => {
    if (!isActive || typeof navigator === 'undefined') {
      setShowInAppBrowser(false);
      setShowIosStorage(false);
      return;
    }
    const ua = navigator.userAgent ?? '';
    const touchPoints = navigator.maxTouchPoints ?? 0;
    setShowInAppBrowser(
      isEmbeddedInAppBrowser(ua) && readStorageItem(INAPP_NOTICE_DISMISSED_KEY) === null
    );
    setShowIosStorage(
      isIOSDevice(ua, touchPoints) && readStorageItem(IOS_NOTICE_DISMISSED_KEY) === null
    );
  }, [isActive]);

  // Load persisted marks + columnar queue data for the active fileHash.
  useEffect(() => {
    if (!isActive) {
      marksRef.current = EMPTY_MARKS;
      knownIndicesRef.current = EMPTY_INDICES;
      readerRef.current = null;
      armedReturnRef.current = null;
      pacePromptRef.current = null;
      setIsReady(false);
      setMarks(EMPTY_MARKS);
      setKnownIndices(EMPTY_INDICES);
      setOrderedCandidates(EMPTY_CANDIDATES);
      setReader(null);
      setEarliestFollowSeconds(null);
      setLaterWeights(new Map());
      setLastMarkedUsername(null);
      setPendingReturn(null);
      setPacePromptTarget(null);
      setStoppedForToday(false);
      setQuotaGateDismissed(false);
      setIsExpanded(false);
      return;
    }

    let cancelled = false;
    setIsReady(false);
    setLaterWeights(new Map());
    setLastMarkedUsername(null);
    setPendingReturn(null);
    setPacePromptTarget(null);
    setQuotaGateDismissed(false);
    armedReturnRef.current = null;
    pacePromptRef.current = null;
    laterSeqRef.current = 0;

    loadCleanupData(fileHash)
      .then(loaded => {
        if (cancelled) return;
        marksRef.current = loaded.marks;
        knownIndicesRef.current = loaded.knownIndices;
        readerRef.current = loaded.reader;

        const hasMarks = loaded.marks.size > 0;
        const currentDay = formatLocalDayKey(Date.now());
        setDayKey(prev => (prev === currentDay ? prev : currentDay));
        const hasTodayUnfollows = countUnfollowedToday(loaded.marks, undefined, currentDay) > 0;
        confirmedAbovePaceDayRef.current =
          hasTodayUnfollows && readStorageItem(ABOVE_PACE_DAY_KEY) === currentDay
            ? currentDay
            : null;
        quotaReachedEmittedRef.current = false;

        setMarks(loaded.marks);
        setKnownIndices(loaded.knownIndices);
        setOrderedCandidates(loaded.orderedCandidates);
        setReader(loaded.reader);
        setEarliestFollowSeconds(loaded.earliestFollowSeconds);
        setIsExpanded(hasMarks);
        setStoppedForToday(hasMarks && readStorageItem(STOPPED_DAY_KEY) === currentDay);
        setIsReady(true);
      })
      .catch(() => {
        if (!cancelled) setIsReady(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isActive, fileHash]);

  const flushMarkSummary = useCallback((checkpoint: boolean) => {
    const counts = sessionCountsRef.current;
    const total = counts.unfollowed + counts.kept + counts.gone + counts.later;
    if (total === 0) return;

    const now = Date.now();
    if (checkpoint) {
      const sinceStart = now - startedAtRef.current;
      const sinceLast =
        lastHiddenFlushAtRef.current === null ? sinceStart : now - lastHiddenFlushAtRef.current;
      if (sinceStart < HIDDEN_CHECKPOINT_MS || sinceLast < HIDDEN_CHECKPOINT_MS) {
        return;
      }
      lastHiddenFlushAtRef.current = now;
    }

    const sig = flushSignature(counts);
    if (sig === lastFlushSigRef.current) return;
    lastFlushSigRef.current = sig;

    cleanupTelemetry.markSummary(
      { ...counts },
      visitIdRef.current || currentFilterSessionId(),
      flushSeqRef.current++
    );
  }, []);

  // Return-triage (visibilitychange + blur/focus) and cumulative telemetry flush (pagehide + unmount).
  useEffect(() => {
    if (!isActive || typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }

    sessionCountsRef.current = freshSessionCounts();
    visitIdRef.current = currentFilterSessionId();
    flushSeqRef.current = 0;
    lastFlushSigRef.current = null;
    startedAtRef.current = Date.now();
    lastHiddenFlushAtRef.current = null;

    const triggerPendingReturn = (): void => {
      const armed = armedReturnRef.current;
      if (!armed) return;
      armedReturnRef.current = null;
      setPendingReturn({ username: armed.username, source: armed.source });
    };

    const handleVisibilityChange = (): void => {
      if (document.visibilityState === 'hidden') {
        if (armedReturnRef.current) {
          armedReturnRef.current.sawHidden = true;
        }
        flushMarkSummary(true);
        return;
      }

      if (document.visibilityState === 'visible' && armedReturnRef.current?.sawHidden) {
        triggerPendingReturn();
      }
    };

    const handleWindowBlur = (): void => {
      if (armedReturnRef.current) {
        armedReturnRef.current.sawBlur = true;
      }
    };

    const handleWindowFocus = (): void => {
      if (document.visibilityState !== 'hidden' && armedReturnRef.current?.sawBlur) {
        triggerPendingReturn();
      }
    };

    const handlePageHide = (): void => {
      flushMarkSummary(false);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('pagehide', handlePageHide);
      flushMarkSummary(false);
    };
  }, [isActive, flushMarkSummary]);

  const persistMark = useCallback(
    async (
      normalized: string,
      state: CleanupMarkState,
      source: CleanupTriggerSource
    ): Promise<DailyQuotaSnapshot | null> => {
      let record: CleanupMarkRecord;
      try {
        record = await marksDB.putMark(normalized, state);
      } catch (error) {
        console.error('[CleanupQueue] Failed to persist mark:', error);
        return null;
      }

      const nextMarks = new Map(marksRef.current);
      nextMarks.set(normalized, record);
      marksRef.current = nextMarks;
      setMarks(nextMarks);
      setDayKey(prev => (prev === record.dayKey ? prev : record.dayKey));

      const resolvedIdx = resolveUsernameIndex(
        normalized,
        knownIndicesRef.current,
        readerRef.current,
        currentCandidateRef.current
      );
      if (resolvedIdx !== undefined && !knownIndicesRef.current.has(normalized)) {
        const nextKnown = new Map(knownIndicesRef.current);
        nextKnown.set(normalized, resolvedIdx);
        knownIndicesRef.current = nextKnown;
        setKnownIndices(nextKnown);
      }

      setLastMarkedUsername(normalized);
      recordSessionAction(sessionCountsRef.current, state, source);

      return computeDailyQuotaSnapshot({
        marks: nextMarks,
        isPro: isProRef.current,
        isYoungAccount: isYoungAccountRef.current,
      });
    },
    []
  );

  const notifyProfileOpened = useCallback((username: string, source: CleanupTriggerSource) => {
    if (!isActiveRef.current) return;
    const normalized = normalizeHandle(username);
    if (!normalized) return;
    armedReturnRef.current = {
      username: normalized,
      source,
      sawHidden: false,
      sawBlur: false,
    };
  }, []);

  const dismissReturn = useCallback(() => {
    armedReturnRef.current = null;
    setPendingReturn(null);
  }, []);

  const applyAction = useCallback(
    async (
      username: string,
      action: CleanupAction,
      source: CleanupTriggerSource
    ): Promise<'applied' | 'blocked_quota' | 'prompt_pace'> => {
      if (!isActiveRef.current) return 'applied';
      const normalized = normalizeHandle(username);
      if (!normalized) return 'applied';

      if (armedReturnRef.current?.username === normalized) {
        armedReturnRef.current = null;
      }
      setPendingReturn(null);

      if (action === 'later') {
        const idx = resolveUsernameIndex(
          normalized,
          knownIndicesRef.current,
          readerRef.current,
          currentCandidateRef.current
        );
        if (idx !== undefined) {
          if (!knownIndicesRef.current.has(normalized)) {
            const nextKnown = new Map(knownIndicesRef.current);
            nextKnown.set(normalized, idx);
            knownIndicesRef.current = nextKnown;
            setKnownIndices(nextKnown);
          }
          const nextWeight = ++laterSeqRef.current;
          setLaterWeights(prev => {
            const next = new Map(prev);
            next.set(idx, nextWeight);
            return next;
          });
        }
        recordSessionAction(sessionCountsRef.current, 'later', source);
        return 'applied';
      }

      if (action === 'unfollowed') {
        const currentDay = formatLocalDayKey(Date.now());
        setDayKey(prev => (prev === currentDay ? prev : currentDay));
        const currentSnapshot = computeDailyQuotaSnapshot({
          marks: marksRef.current,
          isPro: isProRef.current,
          isYoungAccount: isYoungAccountRef.current,
          todayKey: currentDay,
        });
        const confirmedToday = confirmedAbovePaceDayRef.current === currentDay;
        const decision = evaluateUnfollowAttempt(currentSnapshot, confirmedToday);

        if (decision === 'block_free_quota') {
          if (!quotaReachedEmittedRef.current) {
            quotaReachedEmittedRef.current = true;
            cleanupTelemetry.quotaReached(currentSnapshot.isYoungAccount);
          }
          openProSheet('quota', undefined, currentSnapshot.freeLimit);
          return 'blocked_quota';
        }

        if (decision === 'confirm_above_pace') {
          const target = { username: normalized, source };
          pacePromptRef.current = target;
          setPacePromptTarget(target);
          return 'prompt_pace';
        }
      }

      const nextSnapshot = await persistMark(normalized, action, source);
      if (
        nextSnapshot &&
        action === 'unfollowed' &&
        nextSnapshot.isFreeQuotaReached &&
        !quotaReachedEmittedRef.current
      ) {
        quotaReachedEmittedRef.current = true;
        cleanupTelemetry.quotaReached(nextSnapshot.isYoungAccount);
      }

      return 'applied';
    },
    [persistMark]
  );

  const confirmAbovePace = useCallback(async () => {
    const todayKey = formatLocalDayKey(Date.now());
    confirmedAbovePaceDayRef.current = todayKey;
    writeStorageItem(ABOVE_PACE_DAY_KEY, todayKey);

    const target = pacePromptRef.current;
    pacePromptRef.current = null;
    setPacePromptTarget(null);

    if (!target || !isActiveRef.current) return;
    await persistMark(target.username, 'unfollowed', target.source);
  }, [persistMark]);

  const cancelAbovePace = useCallback(() => {
    pacePromptRef.current = null;
    setPacePromptTarget(null);
  }, []);

  const undoMark = useCallback(async (username: string) => {
    if (!isActiveRef.current) return;
    const normalized = normalizeHandle(username);
    if (!normalized) return;

    try {
      await marksDB.deleteMark(normalized);
    } catch (error) {
      console.error('[CleanupQueue] Failed to remove mark:', error);
      return;
    }

    const nextMarks = new Map(marksRef.current);
    nextMarks.delete(normalized);
    marksRef.current = nextMarks;
    setMarks(nextMarks);

    setLastMarkedUsername(prev => (prev === normalized ? null : prev));
  }, []);

  const stopForToday = useCallback(() => {
    writeStorageItem(STOPPED_DAY_KEY, formatLocalDayKey(Date.now()));
    pacePromptRef.current = null;
    setPacePromptTarget(null);
    armedReturnRef.current = null;
    setPendingReturn(null);
    setStoppedForToday(true);
  }, []);

  const resumeToday = useCallback(() => {
    removeStorageItem(STOPPED_DAY_KEY);
    setStoppedForToday(false);
    if (quotaRef.current?.isFreeQuotaReached) {
      setQuotaGateDismissed(true);
    }
    setIsExpanded(true);
  }, []);

  const dismissInAppBrowser = useCallback(() => {
    writeStorageItem(INAPP_NOTICE_DISMISSED_KEY, '1');
    setShowInAppBrowser(false);
  }, []);

  const dismissIosStorage = useCallback(() => {
    writeStorageItem(IOS_NOTICE_DISMISSED_KEY, '1');
    setShowIosStorage(false);
  }, []);

  const notices = useMemo<CleanupPlatformNotices>(
    () => ({
      showInAppBrowser,
      dismissInAppBrowser,
      showIosStorage,
      dismissIosStorage,
    }),
    [showInAppBrowser, dismissInAppBrowser, showIosStorage, dismissIosStorage]
  );

  return {
    isReady,
    marks,
    markedIndices,
    countsByState,
    hideProcessed,
    setHideProcessed,
    quota,
    queueTotal,
    queueProcessedCount,
    currentCandidate,
    lastMarkedUsername,
    isExpanded,
    setIsExpanded,
    stoppedForToday,
    quotaGateDismissed,
    stopForToday,
    resumeToday,
    pendingReturn,
    dismissReturn,
    pacePromptTarget,
    confirmAbovePace,
    cancelAbovePace,
    notifyProfileOpened,
    applyAction,
    undoMark,
    notices,
  };
}
