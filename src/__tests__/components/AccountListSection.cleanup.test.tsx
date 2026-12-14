import 'fake-indexeddb/auto';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AccountBadges, DateSources } from '@/core/types';
import { MARKS_DATABASE, marksDB } from '@/lib/cleanup/marks-db';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { useAppStore } from '@/lib/store';

// jsdom has no layout metrics, so the real virtualizer renders 0 rows.
// Return all `count` items dynamically so real AccountList + real AccountItem render every visible row.
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getTotalSize: () => count * 92,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({
        key: String(index),
        index,
        start: index * 92,
        size: 92,
      })),
    measure: () => {},
    measureElement: () => {},
  }),
}));

const stableMocks = vi.hoisted(() => ({
  filterToIndices: vi.fn(),
  candidateCounts: vi.fn(),
  retry: vi.fn(),
  startCheckout: vi.fn(),
  resetCheckout: vi.fn(),
  isProEnabled: false,
  isProUnlocked: false,
}));

// Fall back to the real IndexedDBFilterEngine in jsdom instead of spawning a worker thread.
vi.mock('@/hooks/useFilterWorker', () => ({
  useFilterWorker: () => ({
    isReady: false,
    hasError: true,
    filterToIndices: stableMocks.filterToIndices,
    candidateCounts: stableMocks.candidateCounts,
    retry: stableMocks.retry,
  }),
}));

vi.mock('@/hooks/useLanguagePrefix', () => ({
  useLanguagePrefix: () => '',
}));

vi.mock('@/hooks/useProExport', () => ({
  useProExport: () => ({
    isEnabled: stableMocks.isProEnabled,
    isUnlocked: stableMocks.isProUnlocked,
    checkoutState: 'idle' as const,
    startCheckout: stableMocks.startCheckout,
    resetCheckout: stableMocks.resetCheckout,
  }),
}));

import { AccountListSection } from '@/components/AccountListSection';

function deleteMarksDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(MARKS_DATABASE);
    req.onsuccess = () => resolve();
    req.onblocked = () => resolve();
    req.onerror = () => reject(req.error);
  });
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

async function seedDataset(
  fileHash: string,
  accounts: AccountBadges[],
  dateSources: DateSources = { following: 'utc' }
): Promise<void> {
  await indexedDBService.saveFileMetadata({
    fileHash,
    fileName: `${fileHash}.zip`,
    fileSize: 2048,
    uploadDate: new Date('2026-06-01T12:00:00Z'),
    accountCount: accounts.length,
    lastAccessed: Date.now(),
    version: 2,
  });
  await indexedDBService.storeAllAccounts(fileHash, accounts, dateSources);
}

describe('AccountListSection cleanup queue integration', () => {
  const OLD_FOLLOW_BASE = Math.floor(Date.now() / 1000) - 400 * 86_400;
  const createdHashes: string[] = [];

  async function seedTracked(fileHash: string, accounts: AccountBadges[]): Promise<void> {
    createdHashes.push(fileHash);
    await seedDataset(fileHash, accounts);
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    stableMocks.isProEnabled = false;
    stableMocks.isProUnlocked = false;
    localStorage.clear();
    sessionStorage.clear();
    useAppStore.getState().setFilters(new Set());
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
  });

  it('wires CleanupQueueCard, inline return-triage from queue and AccountList, CleanupListBar hide/show toggle, and sibling row Undo', async () => {
    const user = userEvent.setup();
    const fileHash = 'cleanup-e2e-hash';

    // 1. Seed real IndexedDB dataset with timestamps (out-of-order so oldest-first sorting is proven)
    await seedTracked(fileHash, [
      {
        username: 'mutual_friend',
        badges: { following: OLD_FOLLOW_BASE - 500, followers: true, mutuals: true },
      },
      {
        username: 'newer_unfollower',
        badges: { following: OLD_FOLLOW_BASE + 200, notFollowingBack: true },
      },
      {
        username: 'oldest_unfollower',
        badges: { following: OLD_FOLLOW_BASE, notFollowingBack: true },
      },
      {
        username: 'third_unfollower',
        badges: { following: OLD_FOLLOW_BASE + 400, notFollowingBack: true },
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/results']}>
        <AccountListSection
          fileHash={fileHash}
          accountCount={4}
          filename="instagram-export.zip"
          isSample={false}
        />
      </MemoryRouter>
    );

    // Wait for CleanupQueueCard compact view and real AccountList rows to render
    await screen.findByText('Cleanup queue', undefined, { timeout: 5000 });
    const startButton = screen.getByRole('button', { name: 'Start one by one' });
    expect(screen.getByText('0 of 40 today')).toBeInTheDocument();
    expect(screen.getByText('Showing 4 accounts')).toBeInTheDocument();

    const feed = screen.getByRole('feed');
    // Single column (no desktop match): the queue comes after the list, not above it.
    expect(
      feed.compareDocumentPosition(screen.getByText('Cleanup queue')) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    await waitFor(() => {
      expect(within(feed).getByText('@oldest_unfollower')).toBeInTheDocument();
      expect(within(feed).getByText('@newer_unfollower')).toBeInTheDocument();
      expect(within(feed).getByText('@mutual_friend')).toBeInTheDocument();
    });

    // 2. Expand Cleanup Queue -> verifies @oldest_unfollower appears first
    await user.click(startButton);

    const openInInstagram = screen.getByRole('link', { name: /Open in Instagram/i });
    expect(openInInstagram).toHaveAttribute('href', 'https://instagram.com/oldest_unfollower');

    // Click "Open in Instagram" -> simulate visibilitychange (hidden -> visible) -> CleanupReturnSheet opens
    await user.click(openInInstagram);
    act(() => {
      setVisibilityState('hidden');
      setVisibilityState('visible');
    });

    const returnDialog = await screen.findByRole('dialog');
    expect(returnDialog).toHaveTextContent('What did you do with @oldest_unfollower?');

    // Click "Unfollowed" inside the return sheet
    await user.click(within(returnDialog).getByRole('button', { name: 'Unfollowed' }));

    // The row stays for a moment, dimmed, so the reader sees it go…
    await waitFor(() => {
      expect(
        within(feed).getByText('@oldest_unfollower').closest('[role="article"]')
      ).toHaveAttribute('data-fading', 'true');
    });

    // …then @oldest_unfollower leaves AccountList, queue advances to @newer_unfollower, quota reads "1 of 40 today"
    await waitFor(
      () => {
        expect(within(feed).queryByText('@oldest_unfollower')).not.toBeInTheDocument();
        expect(screen.getByText('Showing 3 of 4 accounts')).toBeInTheDocument();
        expect(screen.getByText('Accounts (3)')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Open in Instagram/i })).toHaveAttribute(
          'href',
          'https://instagram.com/newer_unfollower'
        );
        expect(screen.getByText('1 of 40 today')).toBeInTheDocument();
      },
      { timeout: 4000 }
    );

    // 3. Click @newer_unfollower directly in AccountList -> visibilitychange -> CleanupReturnSheet asks about @newer_unfollower
    const newerRowLink = within(feed).getByRole('link', { name: /@newer_unfollower/i });
    await user.click(newerRowLink);
    act(() => {
      setVisibilityState('hidden');
      setVisibilityState('visible');
    });

    const listReturnDialog = await screen.findByRole('dialog');
    expect(listReturnDialog).toHaveTextContent('What did you do with @newer_unfollower?');

    // Click "Keep" -> disappears from list without incrementing daily quota ("1 of 40 today")
    await user.click(within(listReturnDialog).getByRole('button', { name: 'Keep' }));

    await waitFor(
      () => {
        expect(within(feed).queryByText('@newer_unfollower')).not.toBeInTheDocument();
        expect(screen.getByText('Showing 2 of 4 accounts')).toBeInTheDocument();
        expect(screen.getByText('Accounts (2)')).toBeInTheDocument();
        expect(within(feed).getByText('@mutual_friend')).toBeInTheDocument();
        expect(within(feed).getByText('@third_unfollower')).toBeInTheDocument();
      },
      { timeout: 4000 }
    );
    expect(screen.getByText('1 of 40 today')).toBeInTheDocument();
    // The list's own count line says what is hidden, with the control beside it.
    expect(screen.getByText('2 marked hidden')).toBeInTheDocument();
    // Quota did not increment on Keep (remains 1 unfollowed today in marksDB)
    const marksAfterKeep = await marksDB.getAllMarks();
    expect(marksAfterKeep.get('oldest_unfollower')?.state).toBe('unfollowed');
    expect(marksAfterKeep.get('newer_unfollower')?.state).toBe('kept');

    // 4. "Show" in the count line -> both marked rows reappear with their mark chips and a sibling Undo
    await user.click(screen.getByRole('button', { name: 'Show' }));

    await waitFor(() => {
      expect(screen.getByText('Showing 4 accounts')).toBeInTheDocument();
      expect(within(feed).getByRole('link', { name: /@oldest_unfollower/i })).toBeInTheDocument();
      expect(within(feed).getByRole('link', { name: /@newer_unfollower/i })).toBeInTheDocument();
    });

    const articles = within(feed).getAllByRole('article');
    const oldestArticle = articles.find(el =>
      within(el).queryByRole('link', { name: /@oldest_unfollower/i })
    );
    const newerArticle = articles.find(el =>
      within(el).queryByRole('link', { name: /@newer_unfollower/i })
    );
    expect(oldestArticle).toBeDefined();
    expect(newerArticle).toBeDefined();

    expect(within(oldestArticle!).getByText('Unfollowed')).toBeInTheDocument();
    expect(within(newerArticle!).getByText('Keep')).toBeInTheDocument();

    const oldestUndoButton = within(oldestArticle!).getByRole('button', {
      name: /Undo @oldest_unfollower/i,
    });
    const newerUndoButton = within(newerArticle!).getByRole('button', {
      name: /Undo @newer_unfollower/i,
    });

    // Valid HTML semantics: neither Undo button may be nested inside an <a>!
    expect(oldestUndoButton.closest('a')).toBeNull();
    expect(newerUndoButton.closest('a')).toBeNull();

    // Click Undo on @oldest_unfollower -> mark deleted, quota returns to "0 of 40 today"
    await user.click(oldestUndoButton);

    await waitFor(() => {
      expect(screen.getByText('0 of 40 today')).toBeInTheDocument();
      expect(screen.getByText('1 marked')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Hide' })).toHaveAttribute('aria-pressed', 'true');
    });
    expect((await marksDB.getAllMarks()).has('oldest_unfollower')).toBe(false);
    expect(
      within(oldestArticle!).queryByRole('button', { name: /Undo @oldest_unfollower/i })
    ).not.toBeInTheDocument();
  });

  it('renders neither CleanupQueueCard nor CleanupReturnSheet when isSample is true', async () => {
    const user = userEvent.setup();
    const fileHash = 'cleanup-sample-hash';

    await seedTracked(fileHash, [
      {
        username: 'demo_unfollower',
        badges: { following: OLD_FOLLOW_BASE, notFollowingBack: true },
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/sample']}>
        <AccountListSection
          fileHash={fileHash}
          accountCount={1}
          filename="Sample Data (Demo)"
          isSample={true}
        />
      </MemoryRouter>
    );

    const demoLink = await screen.findByRole('link', { name: /@demo_unfollower/i });
    expect(screen.getByRole('feed').contains(demoLink)).toBe(true);

    expect(screen.queryByText('Cleanup queue')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start one by one' })).not.toBeInTheDocument();

    // Clicking a row on /sample + returning from background must never open CleanupReturnSheet
    await user.click(demoLink);
    act(() => {
      setVisibilityState('hidden');
      setVisibilityState('visible');
    });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect((await marksDB.getAllMarks()).size).toBe(0);
  });

  it('exports the full filtered selection even while marked accounts are hidden from the list', async () => {
    const user = userEvent.setup();
    const fileHash = 'cleanup-export-hash';
    stableMocks.isProEnabled = true;
    stableMocks.isProUnlocked = true;

    await seedTracked(fileHash, [
      {
        username: 'acct_one',
        badges: { following: OLD_FOLLOW_BASE, notFollowingBack: true },
      },
      {
        username: 'acct_two',
        badges: { following: OLD_FOLLOW_BASE + 100, notFollowingBack: true },
      },
      {
        username: 'acct_three',
        badges: { following: OLD_FOLLOW_BASE + 200, notFollowingBack: true },
      },
      {
        username: 'acct_four',
        badges: { following: OLD_FOLLOW_BASE + 300, notFollowingBack: true },
      },
    ]);
    await marksDB.putMark('acct_one', 'unfollowed');
    await marksDB.putMark('acct_two', 'kept');

    render(
      <MemoryRouter initialEntries={['/results']}>
        <AccountListSection
          fileHash={fileHash}
          accountCount={4}
          filename="instagram-export.zip"
          isSample={false}
        />
      </MemoryRouter>
    );

    // Wait for hidden-marked overlay to take effect: 2 of 4 visible in the list
    await screen.findByText('Showing 2 of 4 accounts', undefined, { timeout: 5000 });
    expect(screen.getByText('2 marked hidden')).toBeInTheDocument();

    // Export still covers all 4 accounts in the selection, not just the 2 unmarked ones
    await user.click(screen.getByRole('button', { name: 'Export' }));
    const exportDialog = await screen.findByRole(
      'dialog',
      { name: 'Choose a format' },
      { timeout: 5000 }
    );
    expect(exportDialog).toHaveTextContent('4 accounts will be exported');
  });
});
