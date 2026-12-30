import 'fake-indexeddb/auto';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AccountBadges, DateSources } from '@/core/types';
import { MARKS_DATABASE, marksDB } from '@/lib/cleanup/marks-db';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import type { ReadyMadeId } from '@/lib/results/ready-made';

const mocks = vi.hoisted(() => ({
  isUnlocked: false,
  edition: 'sold' as 'sold' | 'local' | 'limited',
  openProSheet: vi.fn(),
  markSummary: vi.fn(),
  quotaReached: vi.fn(),
}));

vi.mock('@/hooks/useProExport', () => ({
  useProExport: () => ({
    isEnabled: true,
    isUnlocked: mocks.isUnlocked,
    checkoutState: 'idle' as const,
    startCheckout: vi.fn(),
    resetCheckout: vi.fn(),
  }),
}));

vi.mock('@/hooks/useEdition', () => ({ useEdition: () => mocks.edition }));

vi.mock('@/lib/pro/pro-sheet-opener', () => ({
  openProSheet: mocks.openProSheet,
}));

vi.mock('@/lib/stats/cleanup-events', () => ({
  cleanupTelemetry: {
    markSummary: mocks.markSummary,
    quotaReached: mocks.quotaReached,
  },
}));

vi.mock('@/lib/cleanup/queue-candidates', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/cleanup/queue-candidates')>()),
}));

vi.mock('@/lib/cleanup/username-index', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/cleanup/username-index')>();
  return { ...actual, findIndicesForUsernames: vi.fn(actual.findIndicesForUsernames) };
});

import * as queueCandidates from '@/lib/cleanup/queue-candidates';
import { findIndicesForUsernames } from '@/lib/cleanup/username-index';
import { MARK_FADE_MS, useCleanupQueue } from '@/hooks/useCleanupQueue';

function deleteMarksDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(MARKS_DATABASE);
    req.onsuccess = () => resolve();
    req.onblocked = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function seedAccounts(
  fileHash: string,
  accounts: AccountBadges[],
  dateSources: DateSources = { following: 'utc' }
): Promise<void> {
  await indexedDBService.saveFileMetadata({
    fileHash,
    fileName: `${fileHash}.zip`,
    fileSize: 1024,
    uploadDate: new Date('2026-06-01T12:00:00Z'),
    accountCount: accounts.length,
    lastAccessed: Date.now(),
    version: 2,
  });
  await indexedDBService.storeAllAccounts(fileHash, accounts, dateSources);
}

function setVisibilityState(state: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', {
    value: state,
    configurable: true,
  });
  Object.defineProperty(document, 'hidden', {
    value: state === 'hidden',
    configurable: true,
  });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('useCleanupQueue', () => {
  const OLD_FOLLOW_BASE = Math.floor(Date.now() / 1000) - 400 * 86_400;
  const createdHashes: string[] = [];

  async function seedTracked(
    fileHash: string,
    accounts: AccountBadges[],
    dateSources: DateSources = { following: 'utc' }
  ): Promise<void> {
    createdHashes.push(fileHash);
    await seedAccounts(fileHash, accounts, dateSources);
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    mocks.isUnlocked = false;
    mocks.edition = 'sold';
    localStorage.clear();
    sessionStorage.clear();
    marksDB.close();
    await deleteMarksDatabase();
    setVisibilityState('visible');
  });

  afterEach(async () => {
    marksDB.close();
    for (const hash of createdHashes.splice(0)) {
      await indexedDBService.clearFile(hash).catch(() => {});
    }
    indexedDBService.clearCaches();
    vi.restoreAllMocks();
  });

  it('orders notFollowingBack oldest-first, persists marks, rotates Later, and preserves Kept across a new upload', async () => {
    await seedTracked('upload-1', [
      { username: 'mutual_friend', badges: { following: OLD_FOLLOW_BASE - 500, mutuals: true } },
      {
        username: 'newer_nfb',
        badges: { following: OLD_FOLLOW_BASE + 200, notFollowingBack: true },
      },
      { username: 'oldest_nfb', badges: { following: OLD_FOLLOW_BASE, notFollowingBack: true } },
      { username: 'mid_nfb', badges: { following: OLD_FOLLOW_BASE + 100, notFollowingBack: true } },
      { username: 'undated_nfb', badges: { notFollowingBack: true } },
    ]);

    const { result, rerender } = renderHook(
      ({ fileHash }: { fileHash: string }) =>
        useCleanupQueue({
          fileHash,
          enabled: true,
          truncatedRelationshipFile: 'no-skew',
          dateZones: { following: 'utc' },
        }),
      { initialProps: { fileHash: 'upload-1' } }
    );

    await waitFor(() => expect(result.current.isReady).toBe(true));

    expect(result.current.queueTotal).toBe(4);
    expect(result.current.queueProcessedCount).toBe(0);
    expect(result.current.isExpanded).toBe(false);
    expect(result.current.currentCandidate?.username).toBe('oldest_nfb');

    // Rotate oldest_nfb with Later (not persisted to marksDB)
    await act(async () => {
      await result.current.applyAction('oldest_nfb', 'later', 'queue');
    });
    expect(result.current.currentCandidate?.username).toBe('mid_nfb');
    expect((await marksDB.getAllMarks()).size).toBe(0);

    // Mark mid_nfb as kept, newer_nfb as unfollowed, undated_nfb as gone
    await act(async () => {
      await result.current.applyAction('mid_nfb', 'kept', 'queue');
      await result.current.applyAction('newer_nfb', 'unfollowed', 'queue');
      await result.current.applyAction('undated_nfb', 'gone', 'queue');
    });

    // Deferred oldest_nfb returns after remaining unmarked items are handled
    expect(result.current.currentCandidate?.username).toBe('oldest_nfb');
    expect(result.current.queueProcessedCount).toBe(3);
    expect(result.current.countsByState).toEqual({
      unfollowed: 1,
      removed: 0,
      followed: 0,
      cancelled: 0,
      blocked: 0,
      kept: 1,
      gone: 1,
      total: 3,
    });
    expect(result.current.markedIndices.size).toBe(3);

    const stored = await marksDB.getAllMarks();
    expect(stored.get('mid_nfb')?.state).toBe('kept');
    expect(stored.get('newer_nfb')?.state).toBe('unfollowed');
    expect(stored.get('undated_nfb')?.state).toBe('gone');
    expect(stored.has('oldest_nfb')).toBe(false);

    // Upload 2: newer_nfb is gone from export, mid_nfb moved to index 0, plus a fresh account
    await seedTracked('upload-2', [
      { username: 'mid_nfb', badges: { following: OLD_FOLLOW_BASE + 100, notFollowingBack: true } },
      {
        username: 'brand_new_nfb',
        badges: { following: OLD_FOLLOW_BASE + 300, notFollowingBack: true },
      },
    ]);

    rerender({ fileHash: 'upload-2' });

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
      expect(result.current.queueTotal).toBe(2);
    });

    // Auto-expanded because marks exist, mid_nfb stays kept and mapped to index 0
    expect(result.current.isExpanded).toBe(true);
    expect(result.current.marks.get('mid_nfb')?.state).toBe('kept');
    expect(result.current.markedIndices.has(0)).toBe(true);
    expect(result.current.markedIndices.size).toBe(1);
    expect(result.current.queueProcessedCount).toBe(1);
    expect(result.current.currentCandidate?.username).toBe('brand_new_nfb');

    // Undo restores mid_nfb and clears it from marksDB
    await act(async () => {
      await result.current.undoMark('mid_nfb');
    });
    expect(result.current.marks.has('mid_nfb')).toBe(false);
    expect(result.current.markedIndices.size).toBe(0);
    expect(result.current.currentCandidate?.username).toBe('mid_nfb');
  });

  it('counts every Instagram action toward the 10-free cap and refuses them past it, while Keep/Gone/Later still save', async () => {
    const accounts: AccountBadges[] = Array.from({ length: 15 }, (_, i) => ({
      username: `nfb_${String(i).padStart(2, '0')}`,
      badges: { following: OLD_FOLLOW_BASE + i * 60, notFollowingBack: true },
    }));
    await seedTracked('free-cap-hash', accounts);

    const { result } = renderHook(() =>
      useCleanupQueue({
        fileHash: 'free-cap-hash',
        enabled: true,
        truncatedRelationshipFile: 'no-skew',
        dateZones: { following: 'utc' },
      })
    );

    await waitFor(() => expect(result.current.isReady).toBe(true));

    // Unfollows from the queue and removals, follows and blocks from the list share one limit.
    const actions = ['unfollowed', 'removed', 'followed', 'blocked'] as const;
    await act(async () => {
      for (let i = 0; i < 9; i++) {
        await result.current.applyAction(
          `nfb_${String(i).padStart(2, '0')}`,
          actions[i % actions.length]!,
          i % 2 === 0 ? 'queue' : 'list'
        );
      }
    });

    expect(result.current.quota.usedToday).toBe(9);
    expect(result.current.quota.isFreeQuotaReached).toBe(false);
    expect(mocks.quotaReached).not.toHaveBeenCalled();
    expect(mocks.openProSheet).not.toHaveBeenCalled();

    // 10th unfollow hits the boundary and emits quotaReached(false) once
    await act(async () => {
      await result.current.applyAction('nfb_09', 'unfollowed', 'queue');
    });

    expect(result.current.quota.usedToday).toBe(10);
    expect(result.current.quota.isFreeQuotaReached).toBe(true);
    expect(mocks.quotaReached).toHaveBeenCalledTimes(1);
    expect(mocks.quotaReached).toHaveBeenCalledWith(false);
    expect(mocks.openProSheet).not.toHaveBeenCalled();

    // Past the free limit an Instagram action is refused: the sheet shows it locked behind Pro.
    let outcome: string | undefined;
    await act(async () => {
      outcome = await result.current.applyAction('nfb_10', 'unfollowed', 'list');
    });
    expect(outcome).toBe('blocked');
    expect(mocks.quotaReached).toHaveBeenCalledTimes(1);
    expect(result.current.quota.usedToday).toBe(10);
    expect((await marksDB.getAllMarks()).has('nfb_10')).toBe(false);

    for (const action of ['removed', 'followed', 'blocked'] as const) {
      await act(async () => {
        outcome = await result.current.applyAction('nfb_11', action, 'list');
      });
      expect(outcome).toBe('blocked');
    }

    // Keep, Gone and Later still save, and none of them spends the limit.
    await act(async () => {
      await result.current.applyAction('nfb_11', 'kept', 'list');
      await result.current.applyAction('nfb_12', 'gone', 'list');
      await result.current.applyAction('nfb_14', 'later', 'queue');
    });

    expect(mocks.openProSheet).not.toHaveBeenCalled();
    expect(result.current.quota.usedToday).toBe(10);
    const marksAfterNonQuota = await marksDB.getAllMarks();
    expect(marksAfterNonQuota.get('nfb_11')?.state).toBe('kept');
    expect(marksAfterNonQuota.get('nfb_12')?.state).toBe('gone');
  });

  it('uses young-account 5/20 limits and emits quotaReached(true) when earliest follow is under 180 days old', async () => {
    const recentFollow = Math.floor(Date.now() / 1000) - 30 * 86_400;
    const accounts: AccountBadges[] = Array.from({ length: 7 }, (_, i) => ({
      username: `young_${i}`,
      badges: { following: recentFollow + i * 60, notFollowingBack: true },
    }));
    await seedTracked('young-hash', accounts);

    const { result } = renderHook(() =>
      useCleanupQueue({
        fileHash: 'young-hash',
        enabled: true,
        truncatedRelationshipFile: 'no-skew',
        dateZones: { following: 'utc' },
      })
    );

    await waitFor(() => expect(result.current.isReady).toBe(true));

    expect(result.current.quota.isYoungAccount).toBe(true);
    expect(result.current.quota.freeLimit).toBe(5);
    expect(result.current.quota.recommendedPace).toBe(20);

    await act(async () => {
      for (let i = 0; i < 5; i++) {
        await result.current.applyAction(`young_${i}`, 'unfollowed', 'queue');
      }
    });

    expect(result.current.quota.isFreeQuotaReached).toBe(true);
    expect(mocks.quotaReached).toHaveBeenCalledTimes(1);
    expect(mocks.quotaReached).toHaveBeenCalledWith(true);

    await act(async () => {
      expect(await result.current.applyAction('young_5', 'unfollowed', 'queue')).toBe('blocked');
    });
    expect(result.current.quota.usedToday).toBe(5);
  });

  it.each([
    ['local', 'applied', 11],
    ['limited', 'blocked', 10],
  ] as const)(
    'in a %s build without keys the eleventh action is %s',
    async (edition, eleventh, used) => {
      mocks.edition = edition;
      const hash = `keyless-${edition}`;
      await seedTracked(
        hash,
        Array.from({ length: 12 }, (_, i) => ({
          username: `own_${String(i).padStart(2, '0')}`,
          badges: { following: OLD_FOLLOW_BASE + i * 60, notFollowingBack: true },
        }))
      );
      const { result } = renderHook(() =>
        useCleanupQueue({
          fileHash: hash,
          enabled: true,
          truncatedRelationshipFile: 'no-skew',
          dateZones: { following: 'utc' },
        })
      );
      await waitFor(() => expect(result.current.isReady).toBe(true));

      const outcomes: string[] = [];
      await act(async () => {
        for (let i = 0; i < 11; i++) {
          outcomes.push(
            await result.current.applyAction(
              `own_${String(i).padStart(2, '0')}`,
              'unfollowed',
              'queue'
            )
          );
        }
      });

      expect(outcomes[10]).toBe(eleventh);
      expect(result.current.quota.usedToday).toBe(used);
    }
  );

  it('lets Pro record past 10 and 40, and remembers a confirmation to go past the pace for today', async () => {
    mocks.isUnlocked = true;
    const accounts: AccountBadges[] = Array.from({ length: 45 }, (_, i) => ({
      username: `pro_user_${String(i).padStart(2, '0')}`,
      badges: { following: OLD_FOLLOW_BASE + i * 60, notFollowingBack: true },
    }));
    await seedTracked('pro-pace-hash', accounts);

    const { result } = renderHook(() =>
      useCleanupQueue({
        fileHash: 'pro-pace-hash',
        enabled: true,
        truncatedRelationshipFile: 'no-skew',
        dateZones: { following: 'utc' },
      })
    );

    await waitFor(() => expect(result.current.isReady).toBe(true));
    expect(result.current.quota.isPro).toBe(true);

    await act(async () => {
      for (let i = 0; i < 40; i++) {
        await result.current.applyAction(
          `pro_user_${String(i).padStart(2, '0')}`,
          'unfollowed',
          'queue'
        );
      }
    });

    expect(result.current.quota.usedToday).toBe(40);
    expect(result.current.quota.isAtOrAbovePace).toBe(true);
    expect(result.current.paceConfirmedToday).toBe(false);
    expect(mocks.openProSheet).not.toHaveBeenCalled();

    // The 41st is recorded: the pace question comes before the next profile, not after it.
    await act(async () => {
      await result.current.applyAction('pro_user_40', 'unfollowed', 'queue');
    });
    expect((await marksDB.getAllMarks()).get('pro_user_40')?.state).toBe('unfollowed');
    expect(result.current.quota.usedToday).toBe(41);

    act(() => {
      result.current.confirmAbovePace();
    });
    expect(result.current.paceConfirmedToday).toBe(true);
    expect(localStorage.getItem('su-cleanup-above-pace-day')).not.toBeNull();
  });

  it('supports stopForToday/resumeToday, and dismissible platform notices', async () => {
    mocks.isUnlocked = true;
    const originalUA = navigator.userAgent;
    Object.defineProperty(navigator, 'userAgent', {
      value:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E219 Instagram 325.0.0.29.95',
      configurable: true,
    });

    try {
      const accounts: AccountBadges[] = Array.from({ length: 42 }, (_, i) => ({
        username: `acct_${i}`,
        badges: { following: OLD_FOLLOW_BASE + i * 60, notFollowingBack: true },
      }));
      await seedTracked('notices-and-stop-hash', accounts);

      const { result } = renderHook(() =>
        useCleanupQueue({
          fileHash: 'notices-and-stop-hash',
          enabled: true,
          truncatedRelationshipFile: 'no-skew',
          dateZones: { following: 'utc' },
        })
      );

      await waitFor(() => expect(result.current.isReady).toBe(true));

      expect(result.current.notices.showInAppBrowser).toBe(true);
      expect(result.current.notices.showIosStorage).toBe(true);

      act(() => {
        result.current.notices.dismissInAppBrowser();
        result.current.notices.dismissIosStorage();
      });
      expect(result.current.notices.showInAppBrowser).toBe(false);
      expect(result.current.notices.showIosStorage).toBe(false);

      // Stop and resume today
      act(() => {
        result.current.stopForToday();
      });
      expect(result.current.stoppedForToday).toBe(true);

      act(() => {
        result.current.resumeToday();
      });
      expect(result.current.stoppedForToday).toBe(false);
      expect(result.current.isExpanded).toBe(true);

      // A pending return question is cleared by stopForToday()
      act(() => {
        result.current.notifyProfileOpened('acct_41', 'queue');
        setVisibilityState('hidden');
        setVisibilityState('visible');
      });
      expect(result.current.pendingReturn).toEqual({
        username: 'acct_41',
        source: 'queue',
        relation: { following: true, followers: false, pending: false },
      });

      act(() => {
        result.current.stopForToday();
      });
      expect(result.current.stoppedForToday).toBe(true);
      expect(result.current.pendingReturn).toBeNull();
    } finally {
      Object.defineProperty(navigator, 'userAgent', {
        value: originalUA,
        configurable: true,
      });
    }
  });

  it('keeps the free cap in force after Open queue, and an undo frees the slot', async () => {
    const accounts: AccountBadges[] = Array.from({ length: 12 }, (_, i) => ({
      username: `cap_${String(i).padStart(2, '0')}`,
      badges: { following: OLD_FOLLOW_BASE + i * 60, notFollowingBack: true },
    }));
    await seedTracked('resume-at-cap-hash', accounts);

    const { result } = renderHook(() =>
      useCleanupQueue({
        fileHash: 'resume-at-cap-hash',
        enabled: true,
        truncatedRelationshipFile: 'no-skew',
        dateZones: { following: 'utc' },
      })
    );

    await waitFor(() => expect(result.current.isReady).toBe(true));

    await act(async () => {
      for (let i = 0; i < 10; i++) {
        await result.current.applyAction(
          `cap_${String(i).padStart(2, '0')}`,
          'unfollowed',
          'queue'
        );
      }
    });

    expect(result.current.quota.isFreeQuotaReached).toBe(true);

    // Come back tomorrow -> Done for today -> Open queue
    act(() => {
      result.current.stopForToday();
    });
    expect(result.current.stoppedForToday).toBe(true);

    act(() => {
      result.current.resumeToday();
    });
    expect(result.current.stoppedForToday).toBe(false);
    expect(result.current.isExpanded).toBe(true);
    // Reopening does not lift the cap: the card shows the gate again instead of the next profile.
    expect(result.current.quota.isFreeQuotaReached).toBe(true);

    // Undoing an unfollow frees a slot
    await act(async () => {
      await result.current.undoMark('cap_09');
    });
    expect(result.current.quota.isFreeQuotaReached).toBe(false);
    expect(result.current.quota.freeRemaining).toBe(1);
  });

  it('treats dateZones: null as undated (dateSeconds: null and isYoungAccount: false)', async () => {
    const recentFollow = Math.floor(Date.now() / 1000) - 20 * 86_400;
    await seedTracked('null-zones-hash', [
      {
        username: 'recent_but_no_zone',
        badges: { following: recentFollow, notFollowingBack: true },
      },
    ]);

    const { result } = renderHook(() =>
      useCleanupQueue({
        fileHash: 'null-zones-hash',
        enabled: true,
        truncatedRelationshipFile: 'no-skew',
        dateZones: null,
      })
    );

    await waitFor(() => expect(result.current.isReady).toBe(true));

    expect(result.current.currentCandidate?.username).toBe('recent_but_no_zone');
    expect(result.current.currentCandidate?.dateSeconds).toBeNull();
    expect(result.current.quota.isYoungAccount).toBe(false);
    expect(result.current.quota.freeLimit).toBe(10);
    expect(result.current.quota.recommendedPace).toBe(40);
  });

  it('resets daily quota and stopped-for-today state automatically past local midnight in an open tab', async () => {
    const accounts: AccountBadges[] = Array.from({ length: 12 }, (_, i) => ({
      username: `midnight_${String(i).padStart(2, '0')}`,
      badges: { following: OLD_FOLLOW_BASE + i * 60, notFollowingBack: true },
    }));
    await seedTracked('midnight-hash', accounts);

    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    try {
      vi.setSystemTime(new Date(2026, 5, 1, 23, 59, 50, 0));

      const { result } = renderHook(() =>
        useCleanupQueue({
          fileHash: 'midnight-hash',
          enabled: true,
          truncatedRelationshipFile: 'no-skew',
          dateZones: { following: 'utc' },
        })
      );

      for (let attempt = 0; attempt < 20 && !result.current.isReady; attempt++) {
        await act(async () => {
          await new Promise(resolve => setImmediate(resolve));
        });
      }
      expect(result.current.isReady).toBe(true);

      await act(async () => {
        for (let i = 0; i < 10; i++) {
          await result.current.applyAction(
            `midnight_${String(i).padStart(2, '0')}`,
            'unfollowed',
            'queue'
          );
        }
        result.current.stopForToday();
      });

      expect(result.current.quota.usedToday).toBe(10);
      expect(result.current.quota.isFreeQuotaReached).toBe(true);
      expect(result.current.stoppedForToday).toBe(true);

      // Advance across local midnight without reloading or adding another mark.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(11_000);
      });

      expect(result.current.quota.usedToday).toBe(0);
      expect(result.current.quota.isFreeQuotaReached).toBe(false);
      expect(result.current.stoppedForToday).toBe(false);
      expect(result.current.paceConfirmedToday).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('skips the username-column scan when the opened row supplied its index', async () => {
    await seedTracked('hint-index-hash', [
      { username: 'alice', badges: { following: OLD_FOLLOW_BASE, notFollowingBack: true } },
      { username: 'carol', badges: { followers: true } },
    ]);
    const { result } = renderHook(() =>
      useCleanupQueue({
        fileHash: 'hint-index-hash',
        enabled: true,
        truncatedRelationshipFile: 'no-skew',
        dateZones: { following: 'utc' },
      })
    );
    await waitFor(() => expect(result.current.isReady).toBe(true));
    const scan = vi.mocked(findIndicesForUsernames);

    act(() => {
      result.current.notifyProfileOpened(
        'alice',
        'list',
        { following: false, followers: true, pending: false },
        0
      );
    });
    scan.mockClear();
    await act(async () => {
      await result.current.applyAction('alice', 'kept', 'list');
    });
    expect(scan).not.toHaveBeenCalled();

    scan.mockClear();
    await act(async () => {
      await result.current.applyAction('carol', 'kept', 'list');
    });
    expect(scan).toHaveBeenCalledTimes(1);
  });

  it('fires return-triage only when armed by notifyProfileOpened and cleared on answer or dismiss', async () => {
    await seedTracked('return-triage-hash', [
      { username: 'alice', badges: { following: OLD_FOLLOW_BASE, notFollowingBack: true } },
      { username: 'bob', badges: { following: OLD_FOLLOW_BASE + 100, notFollowingBack: true } },
    ]);

    const { result } = renderHook(() =>
      useCleanupQueue({
        fileHash: 'return-triage-hash',
        enabled: true,
        truncatedRelationshipFile: 'no-skew',
        dateZones: { following: 'utc' },
      })
    );

    await waitFor(() => expect(result.current.isReady).toBe(true));

    // Tab hide + show WITHOUT notifyProfileOpened leaves pendingReturn null
    act(() => {
      setVisibilityState('hidden');
      setVisibilityState('visible');
    });
    expect(result.current.pendingReturn).toBeNull();

    // Desktop blur + focus WITHOUT notifyProfileOpened leaves pendingReturn null
    act(() => {
      window.dispatchEvent(new Event('blur'));
      window.dispatchEvent(new Event('focus'));
    });
    expect(result.current.pendingReturn).toBeNull();

    // Armed via list click -> hidden -> visible opens pendingReturn
    act(() => {
      result.current.notifyProfileOpened('alice', 'list', {
        following: false,
        followers: true,
        pending: false,
      });
    });
    expect(result.current.pendingReturn).toBeNull();

    act(() => {
      setVisibilityState('hidden');
    });
    expect(result.current.pendingReturn).toBeNull();

    act(() => {
      setVisibilityState('visible');
    });
    expect(result.current.pendingReturn).toEqual({
      username: 'alice',
      source: 'list',
      relation: { following: false, followers: true, pending: false },
    });

    // Answering clears pendingReturn
    await act(async () => {
      await result.current.applyAction('alice', 'kept', 'list');
    });
    expect(result.current.pendingReturn).toBeNull();

    // Subsequent tab switch without clicking stays null
    act(() => {
      setVisibilityState('hidden');
      setVisibilityState('visible');
    });
    expect(result.current.pendingReturn).toBeNull();

    // Desktop blur -> focus while armed opens pendingReturn, dismiss clears it
    act(() => {
      result.current.notifyProfileOpened('bob', 'queue');
      window.dispatchEvent(new Event('blur'));
      window.dispatchEvent(new Event('focus'));
    });
    expect(result.current.pendingReturn).toEqual({
      username: 'bob',
      source: 'queue',
      relation: { following: true, followers: false, pending: false },
    });

    act(() => {
      result.current.dismissReturn();
    });
    expect(result.current.pendingReturn).toBeNull();
  });

  it('emits cumulative cleanupTelemetry.markSummary on pagehide and unmount with incrementing seq and zero usernames', async () => {
    await seedTracked('telemetry-hash', [
      { username: 'secret_alice', badges: { following: OLD_FOLLOW_BASE, notFollowingBack: true } },
      {
        username: 'secret_bob',
        badges: { following: OLD_FOLLOW_BASE + 100, notFollowingBack: true },
      },
      {
        username: 'secret_carol',
        badges: { following: OLD_FOLLOW_BASE + 200, notFollowingBack: true },
      },
    ]);

    const { result, unmount } = renderHook(() =>
      useCleanupQueue({
        fileHash: 'telemetry-hash',
        enabled: true,
        truncatedRelationshipFile: 'no-skew',
        dateZones: { following: 'utc' },
      })
    );

    await waitFor(() => expect(result.current.isReady).toBe(true));

    await act(async () => {
      await result.current.applyAction('secret_alice', 'unfollowed', 'queue');
      await result.current.applyAction('secret_bob', 'kept', 'list');
      await result.current.applyAction('secret_carol', 'later', 'queue');
    });

    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });

    expect(mocks.markSummary).toHaveBeenCalledTimes(1);
    const [firstCounts, firstVisitId, firstSeq] = mocks.markSummary.mock.calls[0]!;
    expect(firstCounts).toEqual({
      unfollowed: 1,
      removed: 0,
      followed: 0,
      cancelled: 0,
      blocked: 0,
      kept: 1,
      gone: 0,
      later: 1,
      fromQueue: 2,
      fromList: 1,
      returnShown: 0,
      returnAnswered: 0,
      returnNoChange: 0,
      pacePrompt: 0,
      paceContinue: 0,
    });
    expect(typeof firstVisitId).toBe('string');
    expect(firstVisitId.length).toBeGreaterThan(0);
    expect(firstSeq).toBe(0);

    // Add one more mark and unmount -> supersedes with seq = 1
    await act(async () => {
      await result.current.applyAction('secret_carol', 'gone', 'list');
    });

    unmount();

    expect(mocks.markSummary).toHaveBeenCalledTimes(2);
    const [secondCounts, secondVisitId, secondSeq] = mocks.markSummary.mock.calls[1]!;
    expect(secondCounts).toEqual({
      unfollowed: 1,
      removed: 0,
      followed: 0,
      cancelled: 0,
      blocked: 0,
      kept: 1,
      gone: 1,
      later: 1,
      fromQueue: 2,
      fromList: 2,
      returnShown: 0,
      returnAnswered: 0,
      returnNoChange: 0,
      pacePrompt: 0,
      paceContinue: 0,
    });
    expect(secondVisitId).toBe(firstVisitId);
    expect(secondSeq).toBe(1);

    const serialized = JSON.stringify(mocks.markSummary.mock.calls);
    expect(serialized).not.toContain('secret_alice');
    expect(serialized).not.toContain('secret_bob');
    expect(serialized).not.toContain('secret_carol');
  });

  it('hides marked rows by default, shows them per state, and keeps a fresh mark visible while it fades', async () => {
    await seedTracked('shown-states-hash', [
      { username: 'aa', badges: { following: OLD_FOLLOW_BASE, notFollowingBack: true } },
      { username: 'bb', badges: { following: OLD_FOLLOW_BASE + 60, notFollowingBack: true } },
    ]);
    const { result } = renderHook(() =>
      useCleanupQueue({
        fileHash: 'shown-states-hash',
        enabled: true,
        truncatedRelationshipFile: 'no-skew',
        dateZones: { following: 'utc' },
      })
    );
    await waitFor(() => expect(result.current.isReady).toBe(true));
    expect(result.current.hideProcessed).toBe(true);

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      await act(async () => {
        await result.current.applyAction('aa', 'kept', 'list');
        await result.current.applyAction('bb', 'unfollowed', 'list');
      });

      // Just marked: still in the list, dimmed.
      expect([...result.current.fadingUsernames].sort()).toEqual(['aa', 'bb']);
      expect(result.current.hiddenIndices.size).toBe(0);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(MARK_FADE_MS);
      });
      expect(result.current.fadingUsernames.size).toBe(0);
      expect(result.current.hiddenIndices.size).toBe(2);
    } finally {
      vi.useRealTimers();
    }

    act(() => result.current.toggleMarkState('kept'));
    expect(result.current.shownMarkStates.has('kept')).toBe(true);
    expect(result.current.hiddenIndices.size).toBe(1);
    expect(result.current.hideProcessed).toBe(false);

    act(() => result.current.setHideProcessed(false));
    expect(result.current.hiddenIndices.size).toBe(0);
    act(() => result.current.setHideProcessed(true));
    expect(result.current.hiddenIndices.size).toBe(2);
  });

  it('pauses the return question for list profiles until tomorrow or until resumed; the queue still asks', async () => {
    await seedTracked('pause-hash', [
      { username: 'carl', badges: { following: OLD_FOLLOW_BASE, notFollowingBack: true } },
    ]);
    const { result } = renderHook(() =>
      useCleanupQueue({
        fileHash: 'pause-hash',
        enabled: true,
        truncatedRelationshipFile: 'no-skew',
        dateZones: { following: 'utc' },
      })
    );
    await waitFor(() => expect(result.current.isReady).toBe(true));
    expect(result.current.askPaused).toBe('none');

    act(() => result.current.pauseAsk());
    expect(result.current.askPaused).toBe('today');
    expect(localStorage.getItem('su-cleanup-ask-paused')).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    act(() => {
      result.current.notifyProfileOpened('carl', 'list', {
        following: true,
        followers: false,
        pending: false,
      });
      setVisibilityState('hidden');
      setVisibilityState('visible');
    });
    expect(result.current.pendingReturn).toBeNull();

    act(() => {
      result.current.notifyProfileOpened('carl', 'queue');
      setVisibilityState('hidden');
      setVisibilityState('visible');
    });
    expect(result.current.pendingReturn?.username).toBe('carl');
    act(() => result.current.dismissReturn());

    // A stored day that is not today is no pause.
    localStorage.setItem('su-cleanup-ask-paused', '2020-01-01');
    act(() => result.current.resumeAsk());
    act(() => result.current.pauseAsk());
    expect(result.current.askPaused).toBe('today');
    act(() => result.current.resumeAsk());
    expect(result.current.askPaused).toBe('none');
    expect(localStorage.getItem('su-cleanup-ask-paused')).toBeNull();
  });

  it('keeps the open return question across the checkout round trip and asks it again after any open dialog', async () => {
    await seedTracked('resume-hash', [
      { username: 'dana', badges: { following: OLD_FOLLOW_BASE, notFollowingBack: true } },
    ]);
    const options = {
      fileHash: 'resume-hash',
      enabled: true,
      truncatedRelationshipFile: 'no-skew' as const,
      dateZones: { following: 'utc' as const },
    };
    const first = renderHook(() => useCleanupQueue(options));
    await waitFor(() => expect(first.result.current.isReady).toBe(true));

    act(() => {
      first.result.current.notifyProfileOpened('dana', 'list', {
        following: true,
        followers: true,
        pending: false,
      });
      setVisibilityState('hidden');
      setVisibilityState('visible');
    });
    expect(first.result.current.pendingReturn?.username).toBe('dana');

    // Pro opened from the question: the note is written; the question stays open meanwhile.
    act(() => first.result.current.keepReturnAcrossCheckout());
    expect(JSON.parse(sessionStorage.getItem('su-cleanup-return-resume') ?? 'null')).toEqual({
      username: 'dana',
      source: 'list',
      relation: { following: true, followers: true, pending: false },
      fileHash: 'resume-hash',
    });
    expect(first.result.current.pendingReturn?.username).toBe('dana');
    first.unmount();

    // The page comes back from the payment page with the activation dialog open.
    const activation = document.createElement('div');
    activation.setAttribute('role', 'dialog');
    activation.setAttribute('data-state', 'open');
    document.body.appendChild(activation);

    const second = renderHook(() => useCleanupQueue(options));
    await waitFor(() => expect(second.result.current.isReady).toBe(true));
    expect(second.result.current.pendingReturn).toBeNull();

    act(() => activation.remove());
    await waitFor(() =>
      expect(second.result.current.pendingReturn).toEqual({
        username: 'dana',
        source: 'list',
        relation: { following: true, followers: true, pending: false },
      })
    );

    // Answering it forgets the note.
    await act(async () => {
      await second.result.current.applyAction('dana', 'kept', 'list');
    });
    expect(sessionStorage.getItem('su-cleanup-return-resume')).toBeNull();
    second.unmount();
  });

  it('reads a question kept before requests were known as one without a request', async () => {
    await seedTracked('old-note-hash', [
      { username: 'dana', badges: { following: OLD_FOLLOW_BASE, notFollowingBack: true } },
    ]);
    const relation = { following: true, followers: false };
    sessionStorage.setItem(
      'su-cleanup-return-resume',
      JSON.stringify({ username: 'dana', source: 'queue', relation, fileHash: 'old-note-hash' })
    );
    const { result } = renderHook(() =>
      useCleanupQueue({
        fileHash: 'old-note-hash',
        enabled: true,
        truncatedRelationshipFile: 'no-skew',
        dateZones: { following: 'utc' },
      })
    );
    await waitFor(() =>
      expect(result.current.pendingReturn?.relation).toEqual({ ...relation, pending: false })
    );
  });

  it('degrades gracefully to an inert no-op when enabled is false or indexedDB is undefined', async () => {
    const { result: disabledResult } = renderHook(() =>
      useCleanupQueue({
        fileHash: 'sample-hash',
        enabled: false,
        truncatedRelationshipFile: 'no-skew',
        dateZones: null,
      })
    );

    expect(disabledResult.current.isReady).toBe(false);
    expect(disabledResult.current.queueTotal).toBe(0);
    expect(disabledResult.current.currentCandidate).toBeNull();
    expect(disabledResult.current.marks.size).toBe(0);

    act(() => {
      disabledResult.current.notifyProfileOpened('demo_user', 'list');
      setVisibilityState('hidden');
      setVisibilityState('visible');
    });
    expect(disabledResult.current.pendingReturn).toBeNull();

    const originalIndexedDB = globalThis.indexedDB;
    Object.defineProperty(globalThis, 'indexedDB', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    try {
      const { result: noIdbResult } = renderHook(() =>
        useCleanupQueue({
          fileHash: 'no-idb-hash',
          enabled: true,
          truncatedRelationshipFile: 'no-skew',
          dateZones: null,
        })
      );

      expect(noIdbResult.current.isReady).toBe(false);
      expect(noIdbResult.current.queueTotal).toBe(0);
      expect(noIdbResult.current.currentCandidate).toBeNull();
      expect(noIdbResult.current.marks.size).toBe(0);
    } finally {
      Object.defineProperty(globalThis, 'indexedDB', {
        value: originalIndexedDB,
        configurable: true,
        writable: true,
      });
    }
  });

  describe('one ready-made list', () => {
    const YEAR = 365 * 86_400;
    const ago = (seconds: number) => Math.floor(Date.now() / 1000) - seconds;
    const ZONES = { following: 'utc', followers: 'utc', pending: 'utc' } as const;

    const seedLists = () =>
      seedTracked(
        'lists-hash',
        [
          { username: 'old_oneway', badges: { following: ago(6 * YEAR), notFollowingBack: true } },
          { username: 'mid_oneway', badges: { following: ago(4 * YEAR), notFollowingBack: true } },
          { username: 'fresh_oneway', badges: { following: ago(700), notFollowingBack: true } },
          {
            username: 'old_mutual',
            badges: { following: ago(7 * YEAR), followers: ago(7 * YEAR), mutuals: true },
          },
          { username: 'fan', badges: { followers: ago(3 * 86_400), notFollowedBack: true } },
          { username: 'newest_fan', badges: { followers: ago(86_400), notFollowedBack: true } },
          { username: 'asked', badges: { pending: ago(2 * YEAR) } },
        ],
        ZONES
      );

    function renderList(initial: ReadyMadeId | null) {
      const seen: Array<{ isReady: boolean; queueReady: boolean }> = [];
      const view = renderHook(
        ({ list }: { list: ReadyMadeId | null }) => {
          const queue = useCleanupQueue({
            fileHash: 'lists-hash',
            enabled: true,
            truncatedRelationshipFile: 'no-skew',
            dateZones: ZONES,
            list,
          });
          seen.push({ isReady: queue.isReady, queueReady: queue.queueReady });
          return queue;
        },
        { initialProps: { list: initial } }
      );
      return { ...view, seen };
    }

    beforeEach(seedLists);

    it('walks only the people of the list', async () => {
      const { result } = renderList('followerLast30d');
      await waitFor(() => expect(result.current.queueReady).toBe(true));
      expect(result.current.queueTotal).toBe(2);
      expect(result.current.currentCandidate).toMatchObject({
        username: 'newest_fan',
        dateBadge: 'followers',
        relation: { following: false, followers: true, pending: false },
      });
      expect(result.current.currentCandidate?.dateSeconds).toBeGreaterThan(0);
    });

    it('keeps one set of marks for every list', async () => {
      const { result, rerender } = renderList('followedOver5y');
      await waitFor(() => expect(result.current.queueReady).toBe(true));
      await act(async () => {
        await result.current.applyAction('old_oneway', 'kept', 'queue');
      });

      rerender({ list: 'notBackOver3y' });
      await waitFor(() => expect(result.current.queueReady).toBe(true));
      expect(result.current.queueTotal).toBe(2);
      expect(result.current.queueProcessedCount).toBe(1);
      expect(result.current.currentCandidate?.username).toBe('mid_oneway');
    });

    it('keeps one daily limit for every list', async () => {
      for (let i = 0; i < 10; i++) await marksDB.putMark(`done_${i}`, 'unfollowed');
      const { result, rerender } = renderList('followedOver5y');
      await waitFor(() => expect(result.current.queueReady).toBe(true));
      rerender({ list: 'pendingOver1y' });
      await waitFor(() => expect(result.current.currentCandidate?.username).toBe('asked'));
      await act(async () => {
        expect(await result.current.applyAction('asked', 'cancelled', 'queue')).toBe('blocked');
      });
    });

    it('counts only its own people', async () => {
      await marksDB.putMark('old_oneway', 'unfollowed');
      await marksDB.putMark('mid_oneway', 'unfollowed');
      await marksDB.putMark('fresh_oneway', 'kept');
      await marksDB.putMark('fan', 'removed');
      const { result } = renderList('followerLast30d');
      await waitFor(() => expect(result.current.queueReady).toBe(true));
      expect(result.current.countsByState.total).toBe(4);
      expect(result.current.queueCountsByState).toMatchObject({
        total: 1,
        removed: 1,
        unfollowed: 0,
      });
    });

    it('stays ready while the list changes', async () => {
      const { result, rerender, seen } = renderList(null);
      await waitFor(() => expect(result.current.queueReady).toBe(true));
      expect(result.current.queueTotal).toBe(3);
      seen.length = 0;
      rerender({ list: 'followedOver5y' });
      expect(seen[0]).toEqual({ isReady: true, queueReady: false });
      expect(result.current.currentCandidate).toBeNull();
      await waitFor(() => expect(result.current.queueReady).toBe(true));
      expect(seen.every(render => render.isReady)).toBe(true);
      expect(result.current.currentCandidate?.username).toBe('old_mutual');
    });

    it('ignores the answer for a list already left', async () => {
      const { result, rerender } = renderList(null);
      await waitFor(() => expect(result.current.queueReady).toBe(true));

      let release: (() => void) | undefined;
      const read = queueCandidates.loadQueueCandidates;
      const held = vi
        .spyOn(queueCandidates, 'loadQueueCandidates')
        .mockImplementationOnce(async (...args) => {
          await new Promise<void>(resolve => {
            release = resolve;
          });
          return read(...args);
        });
      rerender({ list: 'followedOver5y' });
      expect(held).toHaveBeenCalledTimes(1);
      rerender({ list: 'followerLast30d' });
      await waitFor(() => expect(result.current.queueReady).toBe(true));
      await act(async () => {
        release?.();
        await held.mock.results[0]!.value;
      });
      expect(result.current.queueTotal).toBe(2);
      expect(result.current.currentCandidate?.username).toBe('newest_fan');
    });

    it('says a list could not be read, and only for that list', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { result, rerender } = renderList(null);
      await waitFor(() => expect(result.current.queueReady).toBe(true));
      vi.spyOn(queueCandidates, 'loadQueueCandidates').mockRejectedValueOnce(new Error('gone'));
      rerender({ list: 'followedOver5y' });
      await waitFor(() => expect(result.current.loadFailed).toBe(true));
      expect(result.current.isReady).toBe(true);
      rerender({ list: null });
      expect(result.current.loadFailed).toBe(false);
      expect(result.current.queueReady).toBe(true);
    });
  });

  describe('visit telemetry context', () => {
    const NFB: AccountBadges[] = [
      { username: 'tel_a', badges: { following: OLD_FOLLOW_BASE, notFollowingBack: true } },
      { username: 'tel_b', badges: { following: OLD_FOLLOW_BASE + 100, notFollowingBack: true } },
    ];

    async function markDaysAgo(daysAgo: number, count = 1): Promise<void> {
      const at = new Date();
      at.setDate(at.getDate() - daysAgo);
      at.setHours(12, 0, 0, 0);
      vi.useFakeTimers({ toFake: ['Date'], now: at });
      try {
        for (let i = 0; i < count; i++) await marksDB.putMark(`old_${daysAgo}_${i}`, 'unfollowed');
      } finally {
        vi.useRealTimers();
      }
    }

    function mount(
      fileHash: string,
      truncatedRelationshipFile: 'no-skew' | 'following' = 'no-skew'
    ) {
      return renderHook(() =>
        useCleanupQueue({
          fileHash,
          enabled: true,
          truncatedRelationshipFile,
          dateZones: { following: 'utc' },
        })
      );
    }

    const pagehide = (): void => {
      act(() => {
        window.dispatchEvent(new Event('pagehide'));
      });
    };

    it('sends nothing for a bare visit with no recent mark', async () => {
      await seedTracked('tel-bare', NFB);
      const { result, unmount } = mount('tel-bare');
      await waitFor(() => expect(result.current.isReady).toBe(true));

      pagehide();
      unmount();

      expect(mocks.markSummary).not.toHaveBeenCalled();
    });

    it('sends once, without activity, when a mark from 3 days ago is held', async () => {
      await seedTracked('tel-recent', NFB);
      await markDaysAgo(3);
      const { result, unmount } = mount('tel-recent');
      await waitFor(() => expect(result.current.isReady).toBe(true));

      pagehide();
      pagehide();
      unmount();

      expect(mocks.markSummary).toHaveBeenCalledTimes(1);
      const [counts, , seq, context] = mocks.markSummary.mock.calls[0]!;
      expect(seq).toBe(0);
      expect(counts.unfollowed).toBe(0);
      expect(context).toMatchObject({
        marks7d: '1-4',
        markedYesterday: false,
        marksUnavailable: false,
        inAppBrowser: false,
      });
    });

    it('reports marked_yesterday, fixed when the visit starts, and buckets the window', async () => {
      await seedTracked('tel-yesterday', NFB);
      await markDaysAgo(1, 5);
      await markDaysAgo(6, 1);
      await markDaysAgo(7, 40);
      const { result } = mount('tel-yesterday');
      await waitFor(() => expect(result.current.isReady).toBe(true));

      pagehide();

      const context = mocks.markSummary.mock.calls[0]![3];
      expect(context.markedYesterday).toBe(true);
      expect(context.marks7d).toBe('5-19');
    });

    it('does not count a mark from the eighth day back, and sends nothing for it alone', async () => {
      await seedTracked('tel-eighth', NFB);
      await markDaysAgo(7, 3);
      const { result, unmount } = mount('tel-eighth');
      await waitFor(() => expect(result.current.isReady).toBe(true));

      pagehide();
      unmount();

      expect(mocks.markSummary).not.toHaveBeenCalled();
    });

    it('leaves marks_7d and marked_yesterday out when the marks cannot be read', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(marksDB, 'getAllMarks').mockRejectedValue(new Error('storage refused'));
      await seedTracked('tel-unavailable', NFB);
      const { result } = mount('tel-unavailable');
      await waitFor(() => expect(result.current.isReady).toBe(true));

      await act(async () => {
        await result.current.applyAction('tel_a', 'later', 'queue');
      });
      pagehide();

      const context = mocks.markSummary.mock.calls[0]![3];
      expect(context.marksUnavailable).toBe(true);
      expect(context.marks7d).toBeUndefined();
      expect(context.markedYesterday).toBeUndefined();
    });

    it('sends is_young_account only when the export can tell the age', async () => {
      await seedTracked('tel-age-known', NFB);
      const known = mount('tel-age-known');
      await waitFor(() => expect(known.result.current.isReady).toBe(true));
      await act(async () => {
        await known.result.current.applyAction('tel_a', 'later', 'queue');
      });
      pagehide();
      expect(mocks.markSummary.mock.calls[0]![3].isYoungAccount).toBe(false);
      known.unmount();
      mocks.markSummary.mockClear();

      await seedTracked('tel-age-unknown', NFB);
      const unknown = mount('tel-age-unknown', 'following');
      await waitFor(() => expect(unknown.result.current.isReady).toBe(true));
      await act(async () => {
        await unknown.result.current.applyAction('tel_a', 'later', 'queue');
      });
      pagehide();
      expect(mocks.markSummary.mock.calls[0]![3].isYoungAccount).toBeUndefined();
    });

    it('counts the return sheet: shown, answered, and nothing changed', async () => {
      await seedTracked('tel-return', NFB);
      const { result } = mount('tel-return');
      await waitFor(() => expect(result.current.isReady).toBe(true));

      act(() => {
        result.current.notifyProfileOpened('tel_a', 'queue');
        window.dispatchEvent(new Event('blur'));
        window.dispatchEvent(new Event('focus'));
      });
      expect(result.current.pendingReturn).not.toBeNull();
      await act(async () => {
        await result.current.applyAction('tel_a', 'kept', 'queue');
      });

      act(() => {
        result.current.notifyProfileOpened('tel_b', 'queue');
        window.dispatchEvent(new Event('blur'));
        window.dispatchEvent(new Event('focus'));
      });
      expect(result.current.pendingReturn).not.toBeNull();
      act(() => {
        result.current.dismissReturn();
      });
      // Dismissing with no sheet open is not an answer.
      act(() => {
        result.current.dismissReturn();
      });
      pagehide();

      const counts = mocks.markSummary.mock.calls[0]![0];
      expect(counts).toMatchObject({ returnShown: 2, returnAnswered: 1, returnNoChange: 1 });
    });

    it('counts the pace dialog shown once and continue pressed', async () => {
      mocks.isUnlocked = true;
      await seedTracked('tel-pace', NFB);
      await markDaysAgo(0, 40);
      const { result } = mount('tel-pace');
      await waitFor(() => expect(result.current.isReady).toBe(true));
      await waitFor(() => expect(result.current.quota.isAtOrAbovePace).toBe(true));

      act(() => {
        result.current.confirmAbovePace();
      });
      pagehide();

      const counts = mocks.markSummary.mock.calls[0]![0];
      expect(counts).toMatchObject({ pacePrompt: 1, paceContinue: 1 });
    });

    describe('when the tab is hidden', () => {
      function startClock(): (seconds: number) => void {
        const start = Date.now();
        const now = vi.spyOn(Date, 'now').mockReturnValue(start);
        return seconds => now.mockReturnValue(start + seconds * 1000);
      }

      const hideAndReturn = (): void => {
        act(() => {
          setVisibilityState('hidden');
          setVisibilityState('visible');
        });
      };

      it('sends the first marks at once, then at most once a minute', async () => {
        await seedTracked('tel-hide-first', NFB);
        const at = startClock();
        const { result } = mount('tel-hide-first');
        await waitFor(() => expect(result.current.isReady).toBe(true));

        await act(async () => {
          await result.current.applyAction('tel_a', 'kept', 'queue');
        });
        at(10);
        hideAndReturn();
        expect(mocks.markSummary).toHaveBeenCalledTimes(1);
        expect(mocks.markSummary.mock.calls[0]![0].kept).toBe(1);

        await act(async () => {
          await result.current.applyAction('tel_b', 'kept', 'queue');
        });
        at(30);
        hideAndReturn();
        expect(mocks.markSummary).toHaveBeenCalledTimes(1);

        at(71);
        hideAndReturn();
        expect(mocks.markSummary).toHaveBeenCalledTimes(2);
        expect(mocks.markSummary.mock.calls[1]![0].kept).toBe(2);
        expect(mocks.markSummary.mock.calls[1]![2]).toBe(1);
      });

      it('does not let a send without activity delay the first marks', async () => {
        await seedTracked('tel-hide-returning', NFB);
        await markDaysAgo(3);
        const at = startClock();
        const { result } = mount('tel-hide-returning');
        await waitFor(() => expect(result.current.isReady).toBe(true));

        at(5);
        hideAndReturn();
        expect(mocks.markSummary).toHaveBeenCalledTimes(1);

        await act(async () => {
          await result.current.applyAction('tel_a', 'kept', 'queue');
        });
        at(20);
        hideAndReturn();
        expect(mocks.markSummary).toHaveBeenCalledTimes(2);
        expect(mocks.markSummary.mock.calls[1]![0].kept).toBe(1);
      });

      it('does not restart the minute when there was nothing new to send', async () => {
        await seedTracked('tel-hide-unchanged', NFB);
        const at = startClock();
        const { result } = mount('tel-hide-unchanged');
        await waitFor(() => expect(result.current.isReady).toBe(true));

        await act(async () => {
          await result.current.applyAction('tel_a', 'kept', 'queue');
        });
        at(10);
        hideAndReturn();
        at(75);
        hideAndReturn();
        expect(mocks.markSummary).toHaveBeenCalledTimes(1);

        await act(async () => {
          await result.current.applyAction('tel_b', 'kept', 'queue');
        });
        at(90);
        hideAndReturn();
        expect(mocks.markSummary).toHaveBeenCalledTimes(2);
      });
    });
  });
});
