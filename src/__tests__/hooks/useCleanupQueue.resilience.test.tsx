import 'fake-indexeddb/auto';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AccountBadges } from '@/core/types';
import { MARKS_DATABASE, marksDB } from '@/lib/cleanup/marks-db';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';

vi.mock('@/hooks/useProExport', () => ({
  useProExport: () => ({
    isEnabled: true,
    isUnlocked: false,
    checkoutState: 'idle' as const,
    startCheckout: vi.fn(),
    resetCheckout: vi.fn(),
  }),
}));

vi.mock('@/lib/stats/cleanup-events', () => ({
  cleanupTelemetry: { markSummary: vi.fn(), quotaReached: vi.fn() },
}));

import { RETURN_ARM_TTL_MS, useCleanupQueue } from '@/hooks/useCleanupQueue';

const OLD_FOLLOW_BASE = Math.floor(Date.now() / 1000) - 400 * 86_400;
const HASH = 'resilience-hash';

function deleteMarksDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(MARKS_DATABASE);
    req.onsuccess = () => resolve();
    req.onblocked = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function seed(): Promise<void> {
  const accounts: AccountBadges[] = ['alice', 'bob', 'carl'].map((username, i) => ({
    username,
    badges: { following: OLD_FOLLOW_BASE + i * 100, notFollowingBack: true },
  }));
  await indexedDBService.saveFileMetadata({
    fileHash: HASH,
    fileName: 'r.zip',
    fileSize: 1024,
    uploadDate: new Date('2026-06-01T12:00:00Z'),
    accountCount: accounts.length,
    lastAccessed: Date.now(),
    version: 2,
  });
  await indexedDBService.storeAllAccounts(HASH, accounts, { following: 'utc' });
}

function renderQueue() {
  return renderHook(() =>
    useCleanupQueue({
      fileHash: HASH,
      enabled: true,
      truncatedRelationshipFile: 'no-skew',
      dateZones: { following: 'utc' },
    })
  );
}

function blurThenFocus(): void {
  window.dispatchEvent(new Event('blur'));
  window.dispatchEvent(new Event('focus'));
}

describe('useCleanupQueue resilience', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    marksDB.close();
    await deleteMarksDatabase();
    await seed();
  });

  afterEach(async () => {
    vi.useRealTimers();
    document.querySelectorAll('[role="dialog"]').forEach(node => node.remove());
    marksDB.close();
    await indexedDBService.clearFile(HASH).catch(() => {});
    indexedDBService.clearCaches();
    vi.restoreAllMocks();
  });

  it("answers 'failed' when the mark cannot be written: nothing is recorded, the question stays open, and the next attempt clears the error", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { result } = renderQueue();
    await waitFor(() => expect(result.current.isReady).toBe(true));

    act(() => {
      result.current.notifyProfileOpened('alice', 'queue');
      blurThenFocus();
    });
    expect(result.current.pendingReturn?.username).toBe('alice');

    const putMark = vi.spyOn(marksDB, 'putMark').mockRejectedValueOnce(new Error('quota'));
    let outcome: string | undefined;
    await act(async () => {
      outcome = await result.current.applyAction('alice', 'unfollowed', 'queue');
    });

    expect(outcome).toBe('failed');
    expect(result.current.saveFailed).toBe(true);
    expect(result.current.marks.size).toBe(0);
    expect(result.current.quota.usedToday).toBe(0);
    expect(result.current.currentCandidate?.username).toBe('alice');
    expect(result.current.pendingReturn?.username).toBe('alice');
    expect((await marksDB.getAllMarks()).size).toBe(0);

    putMark.mockRestore();
    await act(async () => {
      outcome = await result.current.applyAction('alice', 'unfollowed', 'queue');
    });
    expect(outcome).toBe('applied');
    expect(result.current.saveFailed).toBe(false);
    expect(result.current.quota.usedToday).toBe(1);
    expect(result.current.pendingReturn).toBeNull();
  });

  it('logs a failed marks read, still shows the queue, and says progress will not be kept', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(marksDB, 'getAllMarks').mockRejectedValue(new Error('blocked'));
    const { result } = renderQueue();

    await waitFor(() => expect(result.current.isReady).toBe(true));
    expect(result.current.marksUnavailable).toBe(true);
    expect(result.current.marks.size).toBe(0);
    expect(result.current.queueTotal).toBe(3);
    expect(error).toHaveBeenCalled();
  });

  it('logs a failed export read, stays not ready, and says it will not be', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(indexedDBService, 'getBadgeBitset').mockRejectedValue(new Error('gone'));
    const { result } = renderQueue();

    expect(result.current.loadFailed).toBe(false);
    await waitFor(() => expect(result.current.loadFailed).toBe(true));
    expect(error).toHaveBeenCalled();
    expect(result.current.isReady).toBe(false);
    expect(result.current.marksUnavailable).toBe(false);
  });

  it('asks on return only while the arm is fresh: within the TTL it fires, past it it neither fires nor lingers', async () => {
    const { result } = renderQueue();
    await waitFor(() => expect(result.current.isReady).toBe(true));
    vi.useFakeTimers({ toFake: ['Date'] });

    act(() => {
      result.current.notifyProfileOpened('alice', 'list');
    });
    vi.setSystemTime(Date.now() + RETURN_ARM_TTL_MS - 1000);
    act(blurThenFocus);
    expect(result.current.pendingReturn?.username).toBe('alice');

    act(() => {
      result.current.dismissReturn();
      result.current.notifyProfileOpened('bob', 'list');
    });
    vi.setSystemTime(Date.now() + RETURN_ARM_TTL_MS + 1000);
    act(blurThenFocus);
    expect(result.current.pendingReturn).toBeNull();

    act(blurThenFocus);
    expect(result.current.pendingReturn).toBeNull();
  });

  it('holds the return question back while a dialog is open, and shows it once the dialog closes', async () => {
    const { result } = renderQueue();
    await waitFor(() => expect(result.current.isReady).toBe(true));

    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('data-state', 'open');
    document.body.appendChild(dialog);

    act(() => {
      result.current.notifyProfileOpened('alice', 'list');
      blurThenFocus();
    });
    expect(result.current.pendingReturn).toBeNull();

    act(() => {
      dialog.setAttribute('data-state', 'closed');
    });
    await waitFor(() => expect(result.current.pendingReturn?.username).toBe('alice'));
  });
});
