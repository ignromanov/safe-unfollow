import 'fake-indexeddb/auto';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AccountBadges, DateSources } from '@/core/types';
import { MARKS_DATABASE, marksDB } from '@/lib/cleanup/marks-db';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';

const mocks = vi.hoisted(() => ({
  isUnlocked: false,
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

vi.mock('@/lib/pro/pro-sheet-opener', () => ({
  openProSheet: mocks.openProSheet,
}));

vi.mock('@/lib/stats/cleanup-events', () => ({
  cleanupTelemetry: {
    markSummary: mocks.markSummary,
    quotaReached: mocks.quotaReached,
  },
}));

import { useCleanupQueue } from '@/hooks/useCleanupQueue';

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
    localStorage.clear();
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
      const outcome = await result.current.applyAction('oldest_nfb', 'later', 'queue');
      expect(outcome).toBe('applied');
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

  it('enforces the 10-free unfollow cap, emits quotaReached once, blocks the 11th unfollow, and allows Keep/Gone/Later at cap', async () => {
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

    await act(async () => {
      for (let i = 0; i < 9; i++) {
        const res = await result.current.applyAction(
          `nfb_${String(i).padStart(2, '0')}`,
          'unfollowed',
          'queue'
        );
        expect(res).toBe('applied');
      }
    });

    expect(result.current.quota.usedToday).toBe(9);
    expect(result.current.quota.isFreeQuotaReached).toBe(false);
    expect(mocks.quotaReached).not.toHaveBeenCalled();
    expect(mocks.openProSheet).not.toHaveBeenCalled();

    // 10th unfollow hits the boundary and emits quotaReached(false) once
    await act(async () => {
      const res = await result.current.applyAction('nfb_09', 'unfollowed', 'queue');
      expect(res).toBe('applied');
    });

    expect(result.current.quota.usedToday).toBe(10);
    expect(result.current.quota.isFreeQuotaReached).toBe(true);
    expect(mocks.quotaReached).toHaveBeenCalledTimes(1);
    expect(mocks.quotaReached).toHaveBeenCalledWith(false);
    expect(mocks.openProSheet).not.toHaveBeenCalled();

    // 11th unfollow returns blocked_quota, does NOT write to marksDB, opens ProSheet('quota'), does NOT re-emit quotaReached
    await act(async () => {
      const res = await result.current.applyAction('nfb_10', 'unfollowed', 'list');
      expect(res).toBe('blocked_quota');
    });

    expect(mocks.openProSheet).toHaveBeenCalledTimes(1);
    expect(mocks.openProSheet).toHaveBeenCalledWith('quota', undefined, 10);
    expect(mocks.quotaReached).toHaveBeenCalledTimes(1);
    const marksAfterBlock = await marksDB.getAllMarks();
    expect(marksAfterBlock.has('nfb_10')).toBe(false);
    expect(marksAfterBlock.size).toBe(10);

    // Keep, Gone, and Later still succeed at 10/10 without opening ProSheet
    await act(async () => {
      expect(await result.current.applyAction('nfb_11', 'kept', 'list')).toBe('applied');
      expect(await result.current.applyAction('nfb_12', 'gone', 'list')).toBe('applied');
      expect(await result.current.applyAction('nfb_13', 'later', 'queue')).toBe('applied');
    });

    expect(mocks.openProSheet).toHaveBeenCalledTimes(1);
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
        expect(await result.current.applyAction(`young_${i}`, 'unfollowed', 'queue')).toBe(
          'applied'
        );
      }
    });

    expect(result.current.quota.isFreeQuotaReached).toBe(true);
    expect(mocks.quotaReached).toHaveBeenCalledTimes(1);
    expect(mocks.quotaReached).toHaveBeenCalledWith(true);

    await act(async () => {
      expect(await result.current.applyAction('young_5', 'unfollowed', 'queue')).toBe(
        'blocked_quota'
      );
    });
    expect(mocks.openProSheet).toHaveBeenCalledWith('quota', undefined, 5);
  });

  it('allows Pro past 10, prompts once on the 41st mark, and allows the 42nd after confirmAbovePace', async () => {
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
        const res = await result.current.applyAction(
          `pro_user_${String(i).padStart(2, '0')}`,
          'unfollowed',
          'queue'
        );
        expect(res).toBe('applied');
      }
    });

    expect(result.current.quota.usedToday).toBe(40);
    expect(result.current.pacePromptTarget).toBeNull();
    expect(mocks.openProSheet).not.toHaveBeenCalled();

    // 41st mark prompts instead of writing
    await act(async () => {
      const res = await result.current.applyAction('pro_user_40', 'unfollowed', 'queue');
      expect(res).toBe('prompt_pace');
    });

    expect(result.current.pacePromptTarget).toEqual({
      username: 'pro_user_40',
      source: 'queue',
    });
    expect((await marksDB.getAllMarks()).has('pro_user_40')).toBe(false);

    // Confirm saves the 41st mark and lets the 42nd proceed without re-prompting
    await act(async () => {
      await result.current.confirmAbovePace();
    });

    expect(result.current.pacePromptTarget).toBeNull();
    expect(result.current.quota.usedToday).toBe(41);
    expect((await marksDB.getAllMarks()).get('pro_user_40')?.state).toBe('unfollowed');

    await act(async () => {
      const res = await result.current.applyAction('pro_user_41', 'unfollowed', 'queue');
      expect(res).toBe('applied');
    });

    expect(result.current.pacePromptTarget).toBeNull();
    expect(result.current.quota.usedToday).toBe(42);
  });

  it('supports cancelAbovePace, stopForToday/resumeToday, and dismissible platform notices', async () => {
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

      // Cancel above pace leaves 41st account unmarked
      await act(async () => {
        for (let i = 0; i < 40; i++) {
          await result.current.applyAction(`acct_${i}`, 'unfollowed', 'queue');
        }
        expect(await result.current.applyAction('acct_40', 'unfollowed', 'queue')).toBe(
          'prompt_pace'
        );
      });

      act(() => {
        result.current.cancelAbovePace();
      });
      expect(result.current.pacePromptTarget).toBeNull();
      expect((await marksDB.getAllMarks()).has('acct_40')).toBe(false);

      // Re-trigger pace prompt and arm a pending return, then stopForToday() clears both
      await act(async () => {
        expect(await result.current.applyAction('acct_40', 'unfollowed', 'queue')).toBe(
          'prompt_pace'
        );
      });
      act(() => {
        result.current.notifyProfileOpened('acct_41', 'queue');
        setVisibilityState('hidden');
        setVisibilityState('visible');
      });
      expect(result.current.pacePromptTarget).toEqual({ username: 'acct_40', source: 'queue' });
      expect(result.current.pendingReturn).toEqual({ username: 'acct_41', source: 'queue' });

      act(() => {
        result.current.stopForToday();
      });
      expect(result.current.stoppedForToday).toBe(true);
      expect(result.current.pacePromptTarget).toBeNull();
      expect(result.current.pendingReturn).toBeNull();
    } finally {
      Object.defineProperty(navigator, 'userAgent', {
        value: originalUA,
        configurable: true,
      });
    }
  });

  it('sets quotaGateDismissed via resumeToday at free cap and resets it when quota drops below cap', async () => {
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
    expect(result.current.quotaGateDismissed).toBe(false);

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
    expect(result.current.quotaGateDismissed).toBe(true);

    // Keep still works and Unfollowed is still blocked -> openProSheet('quota', undefined, 10)
    await act(async () => {
      expect(await result.current.applyAction('cap_10', 'kept', 'queue')).toBe('applied');
      expect(await result.current.applyAction('cap_11', 'unfollowed', 'queue')).toBe(
        'blocked_quota'
      );
    });
    expect(mocks.openProSheet).toHaveBeenCalledWith('quota', undefined, 10);

    // Undoing an unfollow drops below cap and resets quotaGateDismissed
    await act(async () => {
      await result.current.undoMark('cap_09');
    });
    expect(result.current.quota.isFreeQuotaReached).toBe(false);
    expect(result.current.quotaGateDismissed).toBe(false);
  });

  it('treats dateZones: null as undated (followedAtSeconds: null and isYoungAccount: false)', async () => {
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
    expect(result.current.currentCandidate?.followedAtSeconds).toBeNull();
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
      expect(result.current.quotaGateDismissed).toBe(false);
    } finally {
      vi.useRealTimers();
    }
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
      result.current.notifyProfileOpened('alice', 'list');
    });
    expect(result.current.pendingReturn).toBeNull();

    act(() => {
      setVisibilityState('hidden');
    });
    expect(result.current.pendingReturn).toBeNull();

    act(() => {
      setVisibilityState('visible');
    });
    expect(result.current.pendingReturn).toEqual({ username: 'alice', source: 'list' });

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
    expect(result.current.pendingReturn).toEqual({ username: 'bob', source: 'queue' });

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
      kept: 1,
      gone: 0,
      later: 1,
      fromQueue: 2,
      fromList: 1,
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
      kept: 1,
      gone: 1,
      later: 1,
      fromQueue: 2,
      fromList: 2,
    });
    expect(secondVisitId).toBe(firstVisitId);
    expect(secondSeq).toBe(1);

    const serialized = JSON.stringify(mocks.markSummary.mock.calls);
    expect(serialized).not.toContain('secret_alice');
    expect(serialized).not.toContain('secret_bob');
    expect(serialized).not.toContain('secret_carol');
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
});
