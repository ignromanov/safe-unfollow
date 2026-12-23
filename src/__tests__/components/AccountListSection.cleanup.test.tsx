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

  it('invites to the queue page under the list, asks after a list profile, fades the marked row out, and shows it again from the list header', async () => {
    const user = userEvent.setup();
    const fileHash = 'cleanup-e2e-hash';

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

    // 1. The queue is its own page; /results only invites there. Two placements of the same
    //    card, one per layout: under the filters in the desktop sidebar (before the rows),
    //    under the list in the single column (after them). CSS shows one; jsdom sees both.
    const invites = await screen.findAllByRole(
      'region',
      { name: 'Cleanup queue' },
      { timeout: 5000 }
    );
    expect(invites).toHaveLength(2);
    // The list is filtered after the counts are read; until then the feed is its skeleton.
    expect(await screen.findByText('Showing 3 of 4 — Not following back')).toBeInTheDocument();
    const feed = screen.getByRole('feed');
    const [sidebarInvite, invite] = invites as [HTMLElement, HTMLElement];
    expect(sidebarInvite.className).toMatch(/(^| )hidden( |$)/);
    expect(sidebarInvite.className).toContain('lg:block');
    expect(
      feed.compareDocumentPosition(sidebarInvite) & Node.DOCUMENT_POSITION_PRECEDING
    ).toBeTruthy();
    expect(invite.className).toContain('lg:hidden');
    expect(feed.compareDocumentPosition(invite) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(invite).getByText('0 of 3 reviewed')).toBeInTheDocument();
    expect(within(invite).getByRole('link', { name: 'Open the queue' })).toHaveAttribute(
      'href',
      '/cleanup'
    );
    expect(screen.queryByRole('link', { name: /Open in Instagram/i })).not.toBeInTheDocument();
    await waitFor(() => {
      expect(within(feed).getByText('@oldest_unfollower')).toBeInTheDocument();
    });

    // 2. Open a profile from the list, come back: the return question.
    await user.click(within(feed).getByRole('link', { name: /@oldest_unfollower/i }));
    act(() => {
      setVisibilityState('hidden');
      setVisibilityState('visible');
    });
    const returnDialog = await screen.findByRole('dialog');
    expect(returnDialog).toHaveTextContent('What did you do with @oldest_unfollower?');
    await user.click(within(returnDialog).getByRole('button', { name: 'Unfollowed' }));

    // 3. The row stays for a moment, dimmed, then leaves; the list header gets the marked pill.
    await waitFor(() => {
      expect(
        within(feed).getByText('@oldest_unfollower').closest('[role="article"]')
      ).toHaveAttribute('data-fading', 'true');
    });
    await waitFor(
      () => {
        expect(within(feed).queryByText('@oldest_unfollower')).not.toBeInTheDocument();
        expect(screen.getByText('Showing 2 of 4 — Not following back')).toBeInTheDocument();
        expect(screen.getByText('Accounts (2)')).toBeInTheDocument();
      },
      { timeout: 4000 }
    );
    expect(within(invite).getByText('1 of 3 reviewed')).toBeInTheDocument();
    expect(within(invite).getByText('1 of 40 today')).toBeInTheDocument();
    expect((await marksDB.getAllMarks()).get('oldest_unfollower')?.state).toBe('unfollowed');

    const pill = screen.getByRole('button', { name: '1 marked — show them in the list' });
    expect(pill).toHaveAttribute('aria-pressed', 'false');

    // 4. Show marked rows from the header: the row comes back with its chip and a sibling Undo.
    await user.click(pill);
    await waitFor(() => {
      expect(screen.getByText('Showing 3 of 4 — Not following back')).toBeInTheDocument();
    });
    const article = within(feed)
      .getAllByRole('article')
      .find(el => within(el).queryByRole('link', { name: /@oldest_unfollower/i }));
    expect(article).toBeDefined();
    expect(article!.querySelector('[data-mark="unfollowed"]')).toHaveTextContent('Unfollowed');
    const undo = within(article!).getByRole('button', { name: 'Undo @oldest_unfollower' });
    expect(undo.closest('a')).toBeNull();

    await user.click(undo);
    await waitFor(() => {
      expect(within(invite).getByText('0 of 40 today')).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /show them in the list/ })
      ).not.toBeInTheDocument();
    });
    expect((await marksDB.getAllMarks()).has('oldest_unfollower')).toBe(false);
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
    expect(screen.queryByRole('link', { name: /queue/ })).not.toBeInTheDocument();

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
    await screen.findByText('Showing 2 of 4 — Not following back', undefined, { timeout: 5000 });
    expect(
      screen.getByRole('button', { name: '2 marked — show them in the list' })
    ).toHaveAttribute('aria-pressed', 'false');

    // Export still covers all 4 accounts in the selection, not just the 2 unmarked ones
    await user.click(screen.getByRole('button', { name: 'Export' }));
    const exportDialog = await screen.findByRole(
      'dialog',
      { name: 'Choose a format' },
      { timeout: 5000 }
    );
    expect(exportDialog).toHaveTextContent('4 of 4 in this list');
  });
});
