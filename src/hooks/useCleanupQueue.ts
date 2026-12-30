import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { DateZones, RelationshipSkew } from '@/core/types';
import { useHasPro } from '@/hooks/useHasPro';
import {
  CLEANUP_MARK_STATES,
  formatLocalDayKey,
  marksDB,
  normalizeHandle,
  type CleanupMarkRecord,
  type CleanupMarkState,
} from '@/lib/cleanup/marks-db';
import { QUEUE_RELATION, type CleanupRelation } from '@/lib/cleanup/actions';
import { whenNoDialogOpen } from '@/lib/cleanup/dialog-wait';
import { loadQueueCandidates, type QueueCandidates } from '@/lib/cleanup/queue-candidates';
import { queueListOf } from '@/lib/cleanup/queue-lists';
import { isEmbeddedInAppBrowser, isIOSDevice } from '@/lib/cleanup/platform-notices';
import {
  bucketMarks7d,
  countMarksInLastDays,
  hasMarkOnPreviousDay,
} from '@/lib/cleanup/telemetry-window';
import {
  accountAge,
  computeDailyQuotaSnapshot,
  countActionsToday,
  isQuotaAction,
  type DailyQuotaSnapshot,
} from '@/lib/cleanup/quota';
import {
  ABOVE_PACE_DAY_KEY,
  ASK_PAUSED_KEY,
  INAPP_NOTICE_DISMISSED_KEY,
  IOS_NOTICE_DISMISSED_KEY,
  RETURN_RESUME_KEY,
  STOPPED_DAY_KEY,
  readStorageItem,
  removeStorageItem,
  writeStorageItem,
} from '@/lib/cleanup/storage-keys';
import {
  findEarliestTimestamp,
  findIndicesForUsernames,
  type OrderedCandidate,
} from '@/lib/cleanup/username-index';
import type { StringColumnReader } from '@/lib/indexeddb/bitset';
import type { RowDateBadge } from '@/lib/follow-dates';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import type { ReadyMadeId } from '@/lib/results/ready-made';
import { cleanupTelemetry, type CleanupSessionCounts } from '@/lib/stats/cleanup-events';
import { currentFilterSessionId } from '@/lib/stats/filter-session';

export type CleanupAction = CleanupMarkState | 'later';

/** A pause lasts until local midnight; the list header's Paused pill ends it sooner. */
export type AskPause = 'none' | 'today';
export type CleanupTriggerSource = 'queue' | 'list';

export interface QueueCandidateItem {
  index: number;
  username: string;
  dateSeconds: number | null;
  /** Whose date `dateSeconds` is. */
  dateBadge: RowDateBadge;
  relation: CleanupRelation;
}

export interface PendingReturnTarget {
  username: string;
  source: CleanupTriggerSource;
  /** Decides which Instagram actions the return sheet offers. */
  relation: CleanupRelation;
}

export interface UseCleanupQueueOptions {
  fileHash: string;
  enabled: boolean;
  truncatedRelationshipFile: RelationshipSkew;
  dateZones: DateZones | null;
  /** The ready-made list to go through; `null` (the default) is the whole "Not following back". */
  list?: ReadyMadeId | null;
}

export type CleanupCountsByState = Record<CleanupMarkState, number> & { total: number };

export interface CleanupPlatformNotices {
  showInAppBrowser: boolean;
  dismissInAppBrowser: () => void;
  showIosStorage: boolean;
  dismissIosStorage: () => void;
}

export interface UseCleanupQueueResult {
  isReady: boolean;
  /** The people of the current `list` are read. Changing the list resets this, not `isReady`. */
  queueReady: boolean;
  /** The export could not be read for the queue of the current list. */
  loadFailed: boolean;
  marks: ReadonlyMap<string, CleanupMarkRecord>;
  markedIndices: ReadonlySet<number>;
  /** Every mark on an account of this export. */
  countsByState: CleanupCountsByState;
  /** Only the marks on people of the current list. */
  queueCountsByState: CleanupCountsByState;
  /** True when no marked state is shown in the list (the default). */
  hideProcessed: boolean;
  /** Show (false) or hide (true) every marked state at once. */
  setHideProcessed: (next: boolean) => void;
  /** Mark states whose rows stay in the list; the rest are hidden. */
  shownMarkStates: ReadonlySet<CleanupMarkState>;
  toggleMarkState: (state: CleanupMarkState) => void;
  /** Rows to leave out of the list: marked, in a hidden state, and not fading out. */
  hiddenIndices: ReadonlySet<number>;
  /** Normalized usernames just marked into a hidden state: shown briefly, dimmed, then hidden. */
  fadingUsernames: ReadonlySet<string>;
  /** "What did you do with…" for profiles opened from the list is paused. */
  askPaused: AskPause;
  /** Stop asking after list profiles until local midnight. */
  pauseAsk: () => void;
  resumeAsk: () => void;
  /**
   * Pro was opened from the return question. Keeps the question for this tab, so it comes back
   * after the checkout's full-page round trip; cleared once it is answered or dismissed.
   */
  keepReturnAcrossCheckout: () => void;
  quota: DailyQuotaSnapshot;
  queueTotal: number;
  queueProcessedCount: number;
  currentCandidate: QueueCandidateItem | null;
  lastMarkedUsername: string | null;
  isExpanded: boolean;
  setIsExpanded: (next: boolean) => void;
  stoppedForToday: boolean;
  /** Pro crossed the recommended pace today and chose to continue. */
  paceConfirmedToday: boolean;
  stopForToday: () => void;
  resumeToday: () => void;
  pendingReturn: PendingReturnTarget | null;
  dismissReturn: () => void;
  /** Pro only: continue past the recommended pace for the rest of today. */
  confirmAbovePace: () => void;
  notifyProfileOpened: (
    username: string,
    source: CleanupTriggerSource,
    relation?: CleanupRelation,
    /** Account's column index when the caller already knows it; saves a username-column scan. */
    accountIndex?: number
  ) => void;
  /**
   * Records what the reader did. An Instagram action past the free daily limit is refused
   * ('blocked') — the return sheet shows those answers locked behind Pro before they can be
   * chosen; this is the guard behind it. The queue gates the next profile at the same limit.
   */
  applyAction: (
    username: string,
    action: CleanupAction,
    source: CleanupTriggerSource
  ) => Promise<'applied' | 'blocked' | 'failed'>;
  /** The last answer could not be written to this browser: nothing was recorded. */
  saveFailed: boolean;
  /** The saved marks could not be read: the queue runs without them and keeps nothing. */
  marksUnavailable: boolean;
  undoMark: (username: string) => Promise<void>;
  notices: CleanupPlatformNotices;
}

interface ArmedReturnState {
  username: string;
  source: CleanupTriggerSource;
  relation: CleanupRelation;
  sawHidden: boolean;
  sawBlur: boolean;
  armedAt: number;
}

interface LoadedCleanupState {
  marks: Map<string, CleanupMarkRecord>;
  knownIndices: Map<string, number>;
  queue: QueueCandidates;
  reader: StringColumnReader | null;
  earliestFollowSeconds: number | null;
  marksUnavailable: boolean;
}

/** How long a freshly marked row stays visible, dimmed, before the list drops it. */
export const MARK_FADE_MS = 1600;
const NO_STATES: ReadonlySet<CleanupMarkState> = new Set();
const NO_USERNAMES: ReadonlySet<string> = new Set();
const HIDDEN_CHECKPOINT_MS = 60_000;
/** A profile opened and left unanswered this long ago no longer earns a return question. */
export const RETURN_ARM_TTL_MS = 10 * 60 * 1000;

const EMPTY_MARKS: ReadonlyMap<string, CleanupMarkRecord> = new Map();
const EMPTY_INDICES: ReadonlyMap<string, number> = new Map();
const NO_QUEUES: ReadonlyMap<ReadyMadeId | null, QueueCandidates> = new Map();
const EMPTY_QUEUE: QueueCandidates = { ordered: [], relationOf: () => QUEUE_RELATION };

function freshSessionCounts(): CleanupSessionCounts {
  return {
    unfollowed: 0,
    removed: 0,
    followed: 0,
    cancelled: 0,
    blocked: 0,
    kept: 0,
    gone: 0,
    later: 0,
    fromQueue: 0,
    fromList: 0,
    returnShown: 0,
    returnAnswered: 0,
    returnNoChange: 0,
    pacePrompt: 0,
    paceContinue: 0,
  };
}

function msUntilNextLocalMidnight(nowMs: number): number {
  const now = new Date(nowMs);
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 50);
  return Math.max(1000, nextMidnight.getTime() - nowMs);
}

async function loadCleanupData(
  fileHash: string,
  list: ReadyMadeId | null,
  now: number
): Promise<LoadedCleanupState> {
  let marksUnavailable = false;
  const [loadedMarks, [queue, reader, followingDates]] = await Promise.all([
    marksDB.getAllMarks().catch(error => {
      console.error('[CleanupQueue] Failed to read marks:', error);
      marksUnavailable = true;
      return new Map<string, CleanupMarkRecord>();
    }),
    Promise.all([
      loadQueueCandidates(fileHash, list, now),
      indexedDBService.getUsernameReader(fileHash),
      indexedDBService.getDateColumn(fileHash, 'following'),
    ]),
  ]);

  const knownIndices =
    reader && loadedMarks.size > 0
      ? findIndicesForUsernames(reader, new Set(loadedMarks.keys()))
      : new Map<string, number>();
  const earliestFollowSeconds = findEarliestTimestamp(followingDates);

  return {
    marks: loadedMarks,
    knownIndices,
    queue,
    reader,
    earliestFollowSeconds,
    marksUnavailable,
  };
}

function emptyCounts(): Record<CleanupMarkState, number> {
  return Object.fromEntries(CLEANUP_MARK_STATES.map(state => [state, 0])) as Record<
    CleanupMarkState,
    number
  >;
}

function deriveMarkedSummary(
  marks: ReadonlyMap<string, CleanupMarkRecord>,
  knownIndices: ReadonlyMap<string, number>
): {
  markedIndices: ReadonlySet<number>;
  stateByIndex: ReadonlyMap<number, CleanupMarkState>;
  countsByState: CleanupCountsByState;
} {
  const stateByIndex = new Map<number, CleanupMarkState>();
  const indices = new Set<number>();
  const counts = emptyCounts();

  for (const [username, record] of marks) {
    const idx = knownIndices.get(username);
    if (idx === undefined) continue;
    indices.add(idx);
    stateByIndex.set(idx, record.state);
    if (record.state in counts) counts[record.state] += 1;
  }

  return {
    markedIndices: indices,
    stateByIndex,
    countsByState: { ...counts, total: indices.size },
  };
}

function deriveHiddenIndices(
  marks: ReadonlyMap<string, CleanupMarkRecord>,
  knownIndices: ReadonlyMap<string, number>,
  shown: ReadonlySet<CleanupMarkState>,
  fading: ReadonlySet<string>
): ReadonlySet<number> {
  const hidden = new Set<number>();
  for (const [username, record] of marks) {
    if (shown.has(record.state) || fading.has(username)) continue;
    const idx = knownIndices.get(username);
    if (idx !== undefined) hidden.add(idx);
  }
  return hidden;
}

function readReturnResume(fileHash: string): PendingReturnTarget | null {
  const raw = readStorageItem(RETURN_RESUME_KEY, 'sessionStorage');
  if (raw === null) return null;
  try {
    const value = JSON.parse(raw) as Partial<PendingReturnTarget> & { fileHash?: unknown };
    if (
      value.fileHash !== fileHash ||
      typeof value.username !== 'string' ||
      (value.source !== 'queue' && value.source !== 'list') ||
      typeof value.relation?.following !== 'boolean' ||
      typeof value.relation?.followers !== 'boolean'
    ) {
      return null;
    }
    // A question kept before requests were known has no `pending`.
    const relation = { ...value.relation, pending: value.relation.pending === true };
    return { username: value.username, source: value.source, relation };
  } catch {
    return null;
  }
}

function forgetReturnResume(): void {
  removeStorageItem(RETURN_RESUME_KEY, 'sessionStorage');
}

function readAskPause(todayKey: string): AskPause {
  return readStorageItem(ASK_PAUSED_KEY) === todayKey ? 'today' : 'none';
}

function countMarksInQueue(
  orderedCandidates: readonly OrderedCandidate[],
  stateByIndex: ReadonlyMap<number, CleanupMarkState>
): CleanupCountsByState {
  const counts = emptyCounts();
  let total = 0;
  for (let i = 0; i < orderedCandidates.length; i++) {
    const state = stateByIndex.get(orderedCandidates[i]!.index);
    if (state === undefined) continue;
    total += 1;
    if (state in counts) counts[state] += 1;
  }
  return { ...counts, total };
}

function pickNextCandidate(
  { ordered: orderedCandidates, relationOf }: QueueCandidates,
  markedIndices: ReadonlySet<number>,
  laterWeights: ReadonlyMap<number, number>,
  reader: StringColumnReader | null,
  dateBadge: RowDateBadge,
  dateZones: DateZones | null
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
    dateSeconds: dateZones?.[dateBadge] !== undefined ? winner.dateSeconds : null,
    dateBadge,
    relation: relationOf(winner.index),
  };
}

function resolveUsernameIndex(
  normalized: string,
  knownIndices: ReadonlyMap<string, number>,
  reader: StringColumnReader | null,
  currentCandidate: QueueCandidateItem | null,
  hintIndex?: number
): number | undefined {
  if (hintIndex !== undefined) return hintIndex;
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
  counts[action] += 1;

  if (source === 'queue') counts.fromQueue += 1;
  else counts.fromList += 1;
}

function flushSignature(counts: CleanupSessionCounts, marks7d: string | undefined): string {
  return [
    ...CLEANUP_MARK_STATES,
    'later',
    'fromQueue',
    'fromList',
    'returnShown',
    'returnAnswered',
    'returnNoChange',
    'pacePrompt',
    'paceContinue',
  ]
    .map(key => String(counts[key as keyof CleanupSessionCounts]))
    .concat(marks7d ?? '-')
    .join(':');
}

function hasVisitActivity(counts: CleanupSessionCounts): boolean {
  return (
    CLEANUP_MARK_STATES.reduce((sum, state) => sum + counts[state], counts.later) +
      counts.returnShown +
      counts.returnAnswered +
      counts.returnNoChange +
      counts.pacePrompt +
      counts.paceContinue >
    0
  );
}

export function useCleanupQueue({
  fileHash,
  enabled,
  truncatedRelationshipFile,
  dateZones,
  list = null,
}: UseCleanupQueueOptions): UseCleanupQueueResult {
  // An own build on this computer has no daily cap either; the recommended pace stays.
  const isPro = useHasPro();
  const isActive = enabled && Boolean(fileHash) && typeof indexedDB !== 'undefined';

  const [isReady, setIsReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [marksUnavailable, setMarksUnavailable] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [dayKey, setDayKey] = useState<string>(() => formatLocalDayKey(Date.now()));
  const [marks, setMarks] = useState<ReadonlyMap<string, CleanupMarkRecord>>(EMPTY_MARKS);
  const [knownIndices, setKnownIndices] = useState<ReadonlyMap<string, number>>(EMPTY_INDICES);
  // One entry per list already read: an answer that comes late cannot land on another list.
  const [queues, setQueues] = useState(NO_QUEUES);
  const [failedList, setFailedList] = useState<ReadyMadeId | null | undefined>(undefined);
  const [reader, setReader] = useState<StringColumnReader | null>(null);
  const [earliestFollowSeconds, setEarliestFollowSeconds] = useState<number | null>(null);
  const [laterWeights, setLaterWeights] = useState<ReadonlyMap<number, number>>(new Map());
  const [shownMarkStates, setShownMarkStates] = useState<ReadonlySet<CleanupMarkState>>(NO_STATES);
  const [fadingUsernames, setFadingUsernames] = useState<ReadonlySet<string>>(NO_USERNAMES);
  const [askPaused, setAskPaused] = useState<AskPause>('none');
  const [isExpanded, setIsExpanded] = useState(false);
  const [stoppedForToday, setStoppedForToday] = useState(false);
  const [paceConfirmedToday, setPaceConfirmedToday] = useState(false);
  const [lastMarkedUsername, setLastMarkedUsername] = useState<string | null>(null);
  const [pendingReturn, setPendingReturn] = useState<PendingReturnTarget | null>(null);
  const [showInAppBrowser, setShowInAppBrowser] = useState(false);
  const [showIosStorage, setShowIosStorage] = useState(false);

  // Refs prevent stale closures across rapid sequential actions and event listeners.
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const listRef = useRef(list);
  listRef.current = list;
  const nowRef = useRef(0);
  const marksRef = useRef<ReadonlyMap<string, CleanupMarkRecord>>(marks);
  const knownIndicesRef = useRef<ReadonlyMap<string, number>>(knownIndices);
  const readerRef = useRef<StringColumnReader | null>(reader);
  const isProRef = useRef(isPro);
  isProRef.current = isPro;
  const confirmedAbovePaceDayRef = useRef<string | null>(null);
  const quotaReachedEmittedRef = useRef(false);
  const laterSeqRef = useRef(0);
  const armedReturnRef = useRef<ArmedReturnState | null>(null);
  const openedIndexRef = useRef<{ username: string; index: number } | null>(null);
  const cancelReturnWaitRef = useRef<(() => void) | null>(null);
  const shownRef = useRef(shownMarkStates);
  shownRef.current = shownMarkStates;
  const askPausedRef = useRef(askPaused);
  askPausedRef.current = askPaused;
  const fadeTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const currentCandidateRef = useRef<QueueCandidateItem | null>(null);

  // Telemetry accumulator refs (cumulative per visit, zero usernames).
  const sessionCountsRef = useRef<CleanupSessionCounts>(freshSessionCounts());
  const visitIdRef = useRef('');
  const flushSeqRef = useRef(0);
  const lastFlushSigRef = useRef<string | null>(null);
  const lastHiddenFlushAtRef = useRef<number | null>(null);
  const marksLoadedRef = useRef(false);
  const marksUnavailableRef = useRef(false);
  // Read once when the marks load; a mark made later in the visit does not move it.
  const markedYesterdayRef = useRef<boolean | undefined>(undefined);
  const paceShownRef = useRef(false);

  const hasFollowingZone = dateZones?.following !== undefined;
  const effectiveEarliestFollow = hasFollowingZone ? earliestFollowSeconds : null;

  const age = useMemo(
    () => accountAge({ earliestFollowSeconds: effectiveEarliestFollow, truncatedRelationshipFile }),
    [effectiveEarliestFollow, truncatedRelationshipFile]
  );
  const isYoungAccount = age === 'young';
  const accountAgeRef = useRef(age);
  accountAgeRef.current = age;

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

  const { markedIndices, stateByIndex, countsByState } = useMemo(
    () => deriveMarkedSummary(marks, knownIndices),
    [marks, knownIndices]
  );
  const hiddenIndices = useMemo(
    () => deriveHiddenIndices(marks, knownIndices, shownMarkStates, fadingUsernames),
    [marks, knownIndices, shownMarkStates, fadingUsernames]
  );
  const hideProcessed = shownMarkStates.size === 0;

  const setHideProcessed = useCallback((next: boolean) => {
    setShownMarkStates(next ? NO_STATES : new Set(CLEANUP_MARK_STATES));
  }, []);

  const toggleMarkState = useCallback((state: CleanupMarkState) => {
    setShownMarkStates(prev => {
      const next = new Set(prev);
      if (next.has(state)) next.delete(state);
      else next.add(state);
      return next;
    });
  }, []);

  const stopFading = useCallback((username: string) => {
    const timer = fadeTimersRef.current.get(username);
    if (timer !== undefined) clearTimeout(timer);
    fadeTimersRef.current.delete(username);
    setFadingUsernames(prev => {
      if (!prev.has(username)) return prev;
      const next = new Set(prev);
      next.delete(username);
      return next;
    });
  }, []);

  // A row marked into a hidden state stays on screen, dimmed, long enough to be seen leaving.
  const startFading = useCallback(
    (username: string) => {
      const existing = fadeTimersRef.current.get(username);
      if (existing !== undefined) clearTimeout(existing);
      fadeTimersRef.current.set(
        username,
        setTimeout(() => stopFading(username), MARK_FADE_MS)
      );
      setFadingUsernames(prev => new Set(prev).add(username));
    },
    [stopFading]
  );

  useEffect(() => {
    const timers = fadeTimersRef.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  useEffect(() => {
    setAskPaused(isActive ? readAskPause(dayKey) : 'none');
  }, [isActive, dayKey]);

  const pauseAsk = useCallback(() => {
    writeStorageItem(ASK_PAUSED_KEY, dayKey);
    setAskPaused('today');
    armedReturnRef.current = null;
    forgetReturnResume();
    setPendingReturn(null);
  }, [dayKey]);

  const resumeAsk = useCallback(() => {
    removeStorageItem(ASK_PAUSED_KEY);
    setAskPaused('none');
  }, []);

  const pendingReturnRef = useRef<PendingReturnTarget | null>(null);
  pendingReturnRef.current = pendingReturn;

  const keepReturnAcrossCheckout = useCallback(() => {
    const target = pendingReturnRef.current;
    if (!target) return;
    writeStorageItem(RETURN_RESUME_KEY, JSON.stringify({ ...target, fileHash }), 'sessionStorage');
  }, [fileHash]);

  // Back from checkout (a full page load): ask the same question again, after any dialog the
  // load opened itself — the activation dialog — has closed.
  useEffect(() => {
    if (!isActive || !isReady) return;
    const resumed = readReturnResume(fileHash);
    if (!resumed) return;
    return whenNoDialogOpen(() => setPendingReturn(resumed));
  }, [isActive, isReady, fileHash]);

  const queue = queues.get(list) ?? EMPTY_QUEUE;
  const queueReady = isReady && queue !== EMPTY_QUEUE;
  const { dateBadge } = queueListOf(list);
  const queueTotal = queue.ordered.length;
  const queueCountsByState = useMemo(
    () => countMarksInQueue(queue.ordered, stateByIndex),
    [queue, stateByIndex]
  );

  const currentCandidate = useMemo(
    () => pickNextCandidate(queue, markedIndices, laterWeights, reader, dateBadge, dateZones),
    [queue, markedIndices, laterWeights, reader, dateBadge, dateZones]
  );
  currentCandidateRef.current = currentCandidate;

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
    // A confirmation to go past the pace is for one day only.
    if (confirmedAbovePaceDayRef.current !== dayKey) {
      confirmedAbovePaceDayRef.current = null;
      setPaceConfirmedToday(false);
    }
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
      setIsReady(false);
      setLoadFailed(false);
      setMarksUnavailable(false);
      setSaveFailed(false);
      setMarks(EMPTY_MARKS);
      setKnownIndices(EMPTY_INDICES);
      setQueues(NO_QUEUES);
      setFailedList(undefined);
      setReader(null);
      setEarliestFollowSeconds(null);
      setLaterWeights(new Map());
      setLastMarkedUsername(null);
      setPendingReturn(null);
      setPaceConfirmedToday(false);
      setStoppedForToday(false);
      setIsExpanded(false);
      return;
    }

    let cancelled = false;
    marksLoadedRef.current = false;
    setIsReady(false);
    setLoadFailed(false);
    setFailedList(undefined);
    setLaterWeights(new Map());
    setLastMarkedUsername(null);
    setPendingReturn(null);
    armedReturnRef.current = null;
    laterSeqRef.current = 0;

    const firstList = listRef.current;
    // One clock per file, so its lists cannot disagree about "over 3 years".
    nowRef.current = Date.now();
    loadCleanupData(fileHash, firstList, nowRef.current)
      .then(loaded => {
        if (cancelled) return;
        marksRef.current = loaded.marks;
        marksUnavailableRef.current = loaded.marksUnavailable;
        markedYesterdayRef.current = loaded.marksUnavailable
          ? undefined
          : hasMarkOnPreviousDay(loaded.marks, Date.now());
        marksLoadedRef.current = true;
        knownIndicesRef.current = loaded.knownIndices;
        readerRef.current = loaded.reader;

        const hasMarks = loaded.marks.size > 0;
        const currentDay = formatLocalDayKey(Date.now());
        setDayKey(prev => (prev === currentDay ? prev : currentDay));
        const hasTodayUnfollows = countActionsToday(loaded.marks, currentDay) > 0;
        confirmedAbovePaceDayRef.current =
          hasTodayUnfollows && readStorageItem(ABOVE_PACE_DAY_KEY) === currentDay
            ? currentDay
            : null;
        setPaceConfirmedToday(confirmedAbovePaceDayRef.current !== null);
        quotaReachedEmittedRef.current = false;

        setMarks(loaded.marks);
        setKnownIndices(loaded.knownIndices);
        setQueues(new Map([[firstList, loaded.queue]]));
        setReader(loaded.reader);
        setEarliestFollowSeconds(loaded.earliestFollowSeconds);
        setIsExpanded(hasMarks);
        setStoppedForToday(hasMarks && readStorageItem(STOPPED_DAY_KEY) === currentDay);
        setMarksUnavailable(loaded.marksUnavailable);
        setIsReady(true);
      })
      .catch(error => {
        console.error('[CleanupQueue] Failed to read the export:', error);
        if (cancelled) return;
        setIsReady(false);
        setLoadFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [isActive, fileHash]);

  // Another list of the same file: its people only, the marks and the names are already here.
  useEffect(() => {
    if (!isReady || queues.has(list)) return;
    let cancelled = false;
    setFailedList(undefined);
    loadQueueCandidates(fileHash, list, nowRef.current)
      .then(loaded => {
        if (!cancelled) setQueues(prev => new Map(prev).set(list, loaded));
      })
      .catch(error => {
        console.error('[CleanupQueue] Failed to read the list:', error);
        if (!cancelled) setFailedList(list);
      });
    return () => {
      cancelled = true;
    };
  }, [isReady, queues, list, fileHash]);

  const flushMarkSummary = useCallback((checkpoint: boolean) => {
    const counts = sessionCountsRef.current;
    const now = Date.now();
    const marks7d =
      marksLoadedRef.current && !marksUnavailableRef.current
        ? bucketMarks7d(countMarksInLastDays(marksRef.current, now, 7))
        : undefined;
    // Activity, or a mark held from the last seven days; a bare visit sends nothing.
    if (!hasVisitActivity(counts) && (marks7d === undefined || marks7d === '0')) return;

    if (
      checkpoint &&
      lastHiddenFlushAtRef.current !== null &&
      now - lastHiddenFlushAtRef.current < HIDDEN_CHECKPOINT_MS
    ) {
      return;
    }

    const sig = flushSignature(counts, marks7d);
    if (sig === lastFlushSigRef.current) return;
    lastFlushSigRef.current = sig;
    // Only a send that carried activity starts the minute, so the first marks never wait.
    if (checkpoint && hasVisitActivity(counts)) lastHiddenFlushAtRef.current = now;

    cleanupTelemetry.markSummary(
      { ...counts },
      visitIdRef.current || currentFilterSessionId(),
      flushSeqRef.current++,
      {
        marks7d,
        markedYesterday: marks7d === undefined ? undefined : markedYesterdayRef.current,
        isYoungAccount:
          accountAgeRef.current === 'unknown' ? undefined : accountAgeRef.current === 'young',
        inAppBrowser:
          typeof navigator !== 'undefined' && isEmbeddedInAppBrowser(navigator.userAgent ?? ''),
        marksUnavailable: marksUnavailableRef.current,
      }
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
    lastHiddenFlushAtRef.current = null;
    paceShownRef.current = false;

    const triggerPendingReturn = (): void => {
      const armed = armedReturnRef.current;
      if (!armed) return;
      armedReturnRef.current = null;
      if (Date.now() - armed.armedAt > RETURN_ARM_TTL_MS) return;
      cancelReturnWaitRef.current?.();
      cancelReturnWaitRef.current = whenNoDialogOpen(() => {
        cancelReturnWaitRef.current = null;
        setPendingReturn({
          username: armed.username,
          source: armed.source,
          relation: armed.relation,
        });
      });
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
      cancelReturnWaitRef.current?.();
      cancelReturnWaitRef.current = null;
      flushMarkSummary(false);
    };
  }, [isActive, flushMarkSummary]);

  const persistMark = useCallback(
    async (
      normalized: string,
      state: CleanupMarkState,
      source: CleanupTriggerSource,
      hintIndex?: number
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
        currentCandidateRef.current,
        hintIndex
      );
      if (resolvedIdx !== undefined && !knownIndicesRef.current.has(normalized)) {
        const nextKnown = new Map(knownIndicesRef.current);
        nextKnown.set(normalized, resolvedIdx);
        knownIndicesRef.current = nextKnown;
        setKnownIndices(nextKnown);
      }

      setLastMarkedUsername(normalized);
      recordSessionAction(sessionCountsRef.current, state, source);
      if (!shownRef.current.has(state)) startFading(normalized);

      return computeDailyQuotaSnapshot({
        marks: nextMarks,
        isPro: isProRef.current,
        isYoungAccount: accountAgeRef.current === 'young',
      });
    },
    [startFading]
  );

  const notifyProfileOpened = useCallback(
    (
      username: string,
      source: CleanupTriggerSource,
      relation: CleanupRelation = QUEUE_RELATION,
      accountIndex?: number
    ) => {
      if (!isActiveRef.current) return;
      // The queue always asks; a pause covers profiles opened from the list.
      if (source === 'list' && askPausedRef.current !== 'none') return;
      const normalized = normalizeHandle(username);
      if (!normalized) return;
      openedIndexRef.current =
        accountIndex === undefined ? null : { username: normalized, index: accountIndex };
      armedReturnRef.current = {
        username: normalized,
        source,
        relation,
        sawHidden: false,
        sawBlur: false,
        armedAt: Date.now(),
      };
    },
    []
  );

  // Counted once per question: the return sheet opening, and the pace dialog appearing (the
  // same conditions CleanupQueueCard uses to render it).
  useEffect(() => {
    if (pendingReturn !== null) sessionCountsRef.current.returnShown += 1;
  }, [pendingReturn]);

  const paceDialogShown =
    isActive &&
    isReady &&
    queueTotal > 0 &&
    currentCandidate !== null &&
    !stoppedForToday &&
    quota.isPro &&
    quota.isAtOrAbovePace &&
    !paceConfirmedToday;
  useEffect(() => {
    // Reading another list is not the dialog closing: it must not count as shown twice.
    if (isReady && !queueReady) return;
    if (paceDialogShown && !paceShownRef.current) sessionCountsRef.current.pacePrompt += 1;
    paceShownRef.current = paceDialogShown;
  }, [paceDialogShown, isReady, queueReady]);

  const dismissReturn = useCallback(() => {
    if (pendingReturnRef.current !== null) sessionCountsRef.current.returnNoChange += 1;
    armedReturnRef.current = null;
    cancelReturnWaitRef.current?.();
    cancelReturnWaitRef.current = null;
    setSaveFailed(false);
    forgetReturnResume();
    setPendingReturn(null);
  }, []);

  const applyAction = useCallback(
    async (
      username: string,
      action: CleanupAction,
      source: CleanupTriggerSource
    ): Promise<'applied' | 'blocked' | 'failed'> => {
      if (!isActiveRef.current) return 'applied';
      const normalized = normalizeHandle(username);
      if (!normalized) return 'applied';

      if (isQuotaAction(action) && !isProRef.current) {
        const current = computeDailyQuotaSnapshot({
          marks: marksRef.current,
          isPro: false,
          isYoungAccount: accountAgeRef.current === 'young',
        });
        if (current.isFreeQuotaReached) return 'blocked';
      }

      setSaveFailed(false);
      const answersReturn = pendingReturnRef.current !== null;
      const opened = openedIndexRef.current;
      const hintIndex = opened?.username === normalized ? opened.index : undefined;
      const settleReturn = (): void => {
        if (answersReturn) sessionCountsRef.current.returnAnswered += 1;
        if (armedReturnRef.current?.username === normalized) {
          armedReturnRef.current = null;
        }
        forgetReturnResume();
        setPendingReturn(null);
      };

      if (action === 'later') {
        settleReturn();
        const idx = resolveUsernameIndex(
          normalized,
          knownIndicesRef.current,
          readerRef.current,
          currentCandidateRef.current,
          hintIndex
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

      const nextSnapshot = await persistMark(normalized, action, source, hintIndex);
      if (!nextSnapshot) {
        setSaveFailed(true);
        return 'failed';
      }
      settleReturn();
      if (
        isQuotaAction(action) &&
        nextSnapshot.isFreeQuotaReached &&
        !quotaReachedEmittedRef.current
      ) {
        quotaReachedEmittedRef.current = true;
        cleanupTelemetry.quotaReached(
          accountAgeRef.current === 'unknown' ? null : nextSnapshot.isYoungAccount
        );
      }
      return 'applied';
    },
    [persistMark]
  );

  const confirmAbovePace = useCallback(() => {
    const todayKey = formatLocalDayKey(Date.now());
    confirmedAbovePaceDayRef.current = todayKey;
    writeStorageItem(ABOVE_PACE_DAY_KEY, todayKey);
    setPaceConfirmedToday(true);
    sessionCountsRef.current.paceContinue += 1;
  }, []);

  const undoMark = useCallback(
    async (username: string) => {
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
      stopFading(normalized);
    },
    [stopFading]
  );

  const stopForToday = useCallback(() => {
    writeStorageItem(STOPPED_DAY_KEY, formatLocalDayKey(Date.now()));
    armedReturnRef.current = null;
    forgetReturnResume();
    setPendingReturn(null);
    setStoppedForToday(true);
  }, []);

  const resumeToday = useCallback(() => {
    removeStorageItem(STOPPED_DAY_KEY);
    setStoppedForToday(false);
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
    queueReady,
    loadFailed: loadFailed || failedList === list,
    marks,
    markedIndices,
    countsByState,
    queueCountsByState,
    hideProcessed,
    setHideProcessed,
    shownMarkStates,
    toggleMarkState,
    hiddenIndices,
    fadingUsernames,
    askPaused,
    pauseAsk,
    resumeAsk,
    keepReturnAcrossCheckout,
    quota,
    queueTotal,
    queueProcessedCount: queueCountsByState.total,
    currentCandidate,
    lastMarkedUsername,
    isExpanded,
    setIsExpanded,
    stoppedForToday,
    paceConfirmedToday,
    stopForToday,
    resumeToday,
    pendingReturn,
    dismissReturn,
    confirmAbovePace,
    notifyProfileOpened,
    applyAction,
    saveFailed,
    marksUnavailable,
    undoMark,
    notices,
  };
}
