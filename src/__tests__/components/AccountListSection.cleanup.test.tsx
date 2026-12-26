import 'fake-indexeddb/auto';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AccountBadges, DateSources } from '@/core/types';
import { MARKS_DATABASE, marksDB } from '@/lib/cleanup/marks-db';
import { IndexedDBFilterEngine } from '@/lib/filtering/IndexedDBFilterEngine';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { useAppStore } from '@/lib/store';
import { initRealI18n } from '@tests/utils/real-i18n';

// The heading and the feed's name have plural forms and formatted numbers.
vi.unmock('react-i18next');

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

  beforeAll(initRealI18n);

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

  it('starts the Auto ads script once real rows are on screen, and not for an empty list', async () => {
    vi.stubEnv('VITE_ADSENSE_CLIENT', 'ca-pub-test');
    vi.stubEnv('VITE_AD_PLACEHOLDERS', '');
    const script = () => document.getElementById('adsbygoogle-js');
    const section = (fileHash: string, accountCount: number) => (
      <MemoryRouter initialEntries={['/results']}>
        <AccountListSection fileHash={fileHash} accountCount={accountCount} filename="d.zip" />
      </MemoryRouter>
    );
    try {
      await seedTracked('ads-empty-hash', []);
      const empty = render(section('ads-empty-hash', 0));
      await screen.findByRole('heading', { name: '0 accounts in this file' }, { timeout: 5000 });
      expect(script()).toBeNull();
      empty.unmount();

      await seedTracked('ads-rows-hash', [
        { username: 'one_unfollower', badges: { following: true, notFollowingBack: true } },
      ]);
      render(section('ads-rows-hash', 1));
      expect(script()).toBeNull();
      await screen.findByText('@one_unfollower', undefined, { timeout: 5000 });

      await waitFor(() => expect(script()).not.toBeNull());
    } finally {
      vi.unstubAllEnvs();
      script()?.remove();
    }
  });

  it('offers the queue page above the list, asks after a list profile, fades the marked row out, and shows it again from the list header', async () => {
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

    // 1. The queue is its own page; /results only leads there, from the row above the list.
    const start = await screen.findByRole('link', { name: 'Start cleanup' }, { timeout: 5000 });
    expect(start).toHaveAttribute('href', '/cleanup');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('3 don’t follow you back');
    // The box of the rows comes with the first of them.
    await screen.findAllByRole('article');
    const feed = screen.getByRole('feed', { name: 'Accounts (3)' });
    expect(start.compareDocumentPosition(feed) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Real rows: what the open list already says about everyone in it is not repeated.
    expect(await within(feed).findAllByRole('article')).toHaveLength(3);
    expect(within(feed).queryByText('Following')).not.toBeInTheDocument();
    expect(within(feed).queryByText('Not following back')).not.toBeInTheDocument();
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
        expect(screen.getByRole('feed', { name: 'Accounts (2)' })).toBe(feed);
      },
      { timeout: 4000 }
    );
    // The heading counts the file, not the rows left to see.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('3 don’t follow you back');
    expect(screen.getByRole('link', { name: 'Continue cleanup' })).toBeInTheDocument();
    expect((await marksDB.getAllMarks()).get('oldest_unfollower')?.state).toBe('unfollowed');

    const pill = screen.getByRole('button', { name: '1 marked — show them in the list' });
    expect(pill).toHaveAttribute('aria-pressed', 'false');

    // 4. Show marked rows from the header: the row comes back with its chip and a sibling Undo.
    await user.click(pill);
    await waitFor(() => {
      expect(screen.getByRole('feed', { name: 'Accounts (3)' })).toBe(feed);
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
      expect(screen.getByRole('link', { name: 'Start cleanup' })).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /show them in the list/ })
      ).not.toBeInTheDocument();
    });
    expect((await marksDB.getAllMarks()).has('oldest_unfollower')).toBe(false);

    // 5. The question can be switched off, and back on, under the rows.
    const ask = screen.getByRole('switch', {
      name: 'Ask what I did after opening a profile from the list',
    });
    expect(feed.compareDocumentPosition(ask) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(ask).toBeChecked();
    await user.click(ask);
    expect(ask).not.toBeChecked();
    expect(screen.getByText('Off until tomorrow')).toBeInTheDocument();
    await user.click(ask);
    expect(ask).toBeChecked();
  });

  it('offers no cleanup and asks nothing when isSample is true', async () => {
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

    const demoLink = await screen.findByRole(
      'link',
      { name: /@demo_unfollower/i },
      { timeout: 5000 }
    );
    expect(screen.getByRole('feed').contains(demoLink)).toBe(true);

    expect(screen.queryByRole('link', { name: /cleanup/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();

    // Clicking a row on /sample + returning from background must never open CleanupReturnSheet
    await user.click(demoLink);
    act(() => {
      setVisibilityState('hidden');
      setVisibilityState('visible');
    });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect((await marksDB.getAllMarks()).size).toBe(0);
  });

  describe('rows and marks', () => {
    const NAMES = ['one', 'two', 'three'];
    const seed = async (fileHash: string) => {
      await seedTracked(
        fileHash,
        NAMES.map((username, i) => ({
          username,
          badges: { following: OLD_FOLLOW_BASE + i, notFollowingBack: true },
        }))
      );
      await marksDB.putMark('one', 'kept');
    };
    const open = (fileHash: string) =>
      render(
        <MemoryRouter initialEntries={['/results']}>
          <AccountListSection fileHash={fileHash} accountCount={3} filename="d.zip" />
        </MemoryRouter>
      );
    const cleanupPlace = () => document.querySelector('[data-slot="cleanup-place"]');
    const pill = () => screen.queryByRole('button', { name: /marked/ });

    it('never shows a row before the marks are known', async () => {
      await seed('marks-late-hash');
      const real = marksDB.getAllMarks.bind(marksDB);
      let release = () => {};
      const gate = new Promise<void>(resolve => {
        release = resolve;
      });
      const read = vi.spyOn(marksDB, 'getAllMarks').mockImplementation(async () => {
        await gate;
        return real();
      });
      const filtered = vi.spyOn(IndexedDBFilterEngine.prototype, 'filterToIndices');
      // Not inside act(), which would hold the updates back.
      const tick = () => new Promise(resolve => setTimeout(resolve, 0));
      try {
        open('marks-late-hash');
        await waitFor(() => expect(filtered).toHaveBeenCalled(), { timeout: 5000 });
        await filtered.mock.results[0]!.value;
        await tick();
        // Reads of one store are served in order: once this one is back, so is any the list made.
        await indexedDBService.getAccountsByRange('marks-late-hash', 0, NAMES.length);
        await tick();
        expect(screen.queryByRole('article')).toBeNull();
        expect(screen.getAllByTestId('account-row-skeleton').length).toBeGreaterThan(0);
        expect(pill()).toBeNull();

        release();

        await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(2));
        expect(pill()).toBeInTheDocument();
      } finally {
        filtered.mockRestore();
        read.mockRestore();
      }
    });

    it.each([
      ['fails', () => Promise.reject(new Error('no marks'))],
      ['never answers', () => new Promise<never>(() => {})],
    ])('shows the rows when the read of the marks %s', async (_, read) => {
      await seed('marks-lost-hash');
      const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
      const spy = vi.spyOn(marksDB, 'getAllMarks').mockImplementation(read);
      try {
        open('marks-lost-hash');

        await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(3), {
          timeout: 4000,
        });
        // The row of actions stops waiting with the rows: Export gets the whole width.
        expect(cleanupPlace()).toBeNull();
      } finally {
        spy.mockRestore();
        quiet.mockRestore();
      }
    });

    it('still offers the queue when it answers after the wait', async () => {
      await seed('marks-slow-hash');
      const real = marksDB.getAllMarks.bind(marksDB);
      let release = () => {};
      const gate = new Promise<void>(resolve => {
        release = resolve;
      });
      const read = vi.spyOn(marksDB, 'getAllMarks').mockImplementation(async () => {
        await gate;
        return real();
      });
      const link = () => screen.queryByRole('link', { name: /cleanup/i });
      try {
        open('marks-slow-hash');
        await waitFor(() => expect(cleanupPlace()).not.toBeNull(), { timeout: 4000 });
        await waitFor(() => expect(cleanupPlace()).toBeNull(), { timeout: 4000 });
        expect(link()).toBeNull();

        release();

        await waitFor(() => expect(link()).toBeInTheDocument());
      } finally {
        read.mockRestore();
      }
    });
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
    await screen.findByRole('feed', { name: 'Accounts (2)' }, { timeout: 5000 });
    // The bar comes with the first rows, which load after the list is known.
    expect(
      await screen.findByRole('button', { name: '2 marked — show them in the list' })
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
