import 'fake-indexeddb/auto';
import { configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import * as queueCandidates from '@/lib/cleanup/queue-candidates';
import type { AccountBadges, BadgeKey } from '@/core/types';
import type { ResultsExportControlsProps } from '@/components/export/ResultsExportControls';
import { IndexedDBFilterEngine } from '@/lib/filtering/IndexedDBFilterEngine';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { useAppStore } from '@/lib/store';
import { initRealI18n } from '@tests/utils/real-i18n';

vi.unmock('react-i18next');

// The whole page redraws on every press. Under coverage on a busy CI runner that can take longer
// than the default second, and the wait then fails on a page that is only slow.
configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 30_000 });

// jsdom has no layout, so the real virtualizer would draw no rows.
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getTotalSize: () => count * 92,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({ key: index, index, start: index * 92 })),
    measureElement: () => {},
    scrollToOffset: () => {},
  }),
}));

// No worker in jsdom: the page falls back to the real engine on the main thread.
vi.mock('@/hooks/useFilterWorker', () => ({
  useFilterWorker: () => ({ isReady: false, hasError: true, retry: () => {} }),
}));

vi.mock('@/lib/cleanup/queue-candidates', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/cleanup/queue-candidates')>()),
}));

const caveats = vi.hoisted(() => ({ truncated: 'no-skew' as 'no-skew' | 'followers' }));
vi.mock('@/hooks/useUploadCaveats', () => ({
  useUploadCaveats: () => ({
    isRead: true,
    followRequestsUnreadable: false,
    unreadableOptionalBadges: [],
    truncatedRelationshipFile: caveats.truncated,
    dateZones: { following: 'utc', followers: 'utc' },
    datesStale: false,
  }),
}));

const exported = vi.hoisted(() => ({ props: null as unknown }));
vi.mock('@/components/export/ResultsExportControls', () => ({
  ResultsExportControls: (props: unknown) => {
    exported.props = props;
    return null;
  },
}));

vi.mock('@/hooks/useProExport', () => ({
  useProExport: () => ({
    isEnabled: true,
    isUnlocked: true,
    checkoutState: 'idle' as const,
    startCheckout: () => {},
    resetCheckout: () => {},
  }),
}));

import { AccountListSection } from '@/components/AccountListSection';

const DAY = 86_400;
const HASH = 'ready-made-page';
const ago = (days: number) => Math.floor(Date.now() / 1000) - days * DAY;
const notBack = (username: string, days: number, extra = {}): AccountBadges => ({
  username,
  badges: { following: ago(days), notFollowingBack: true, ...extra },
});

const ACCOUNTS: AccountBadges[] = [
  notBack('anna', 6 * 366),
  notBack('boris', 4 * 366),
  notBack('clara', 5),
  notBack('dora', 400, { close: true }),
  {
    username: 'egor',
    badges: { following: ago(6 * 366), followers: ago(3), mutuals: true },
  },
];

const names = () =>
  screen
    .queryAllByText(/^@/)
    .map(row => row.textContent!.slice(1))
    .join(' ');
const user = userEvent.setup();
const title = () => screen.getByRole('heading', { level: 1 }).textContent;
const buttons = () => screen.queryByRole('group', { name: 'Ready-made lists' });
const chip = (name: RegExp) => within(buttons()!).getByRole('button', { name });
const exportProps = () => exported.props as ResultsExportControlsProps;

async function store(truncated: 'no-skew' | 'followers') {
  await indexedDBService.saveFileMetadata({
    fileHash: HASH,
    fileName: 'export.zip',
    fileSize: 1,
    uploadDate: new Date(),
    accountCount: ACCOUNTS.length,
    lastAccessed: Date.now(),
    version: 2,
    truncatedRelationshipFile: truncated,
  });
  await indexedDBService.storeAllAccounts(HASH, ACCOUNTS, { following: 'utc', followers: 'utc' });
}

async function openPage(filters: BadgeKey[] = ['notFollowingBack'], isSample = false) {
  useAppStore.getState().setFilters(new Set(filters));
  render(
    <MemoryRouter initialEntries={['/results']}>
      <AccountListSection
        fileHash={HASH}
        accountCount={ACCOUNTS.length}
        filename="export.zip"
        isSample={isSample}
      />
    </MemoryRouter>
  );
  await waitFor(() => expect(names()).not.toBe(''));
}

describe('ready-made lists on the results page', () => {
  beforeAll(initRealI18n);

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    caveats.truncated = 'no-skew';
    await store('no-skew');
  });

  afterEach(async () => {
    await indexedDBService.clearFile(HASH);
    indexedDBService.clearCaches();
  });

  it('should open the part, and everyone again on the second press', async () => {
    await openPage();
    expect(names()).toBe('anna boris clara dora');

    await user.click(chip(/^Over 3 years 2$/));
    await waitFor(() => expect(names()).toBe('anna boris'));
    expect(title()).toBe('Following 3+ years: 2');
    expect(chip(/^Over 3 years/)).toHaveAttribute('aria-pressed', 'true');

    await user.click(chip(/^Over 3 years/));
    await waitFor(() => expect(names()).toBe('anna boris clara dora'));
    expect(title()).toBe('4 don’t follow you back');
  });

  it('should keep the rows and the button while the queue of a list is read', async () => {
    await openPage();
    await screen.findByRole('link', { name: 'Start cleanup' });
    expect(screen.getByRole('switch')).toBeInTheDocument();
    const read = vi
      .spyOn(queueCandidates, 'loadQueueCandidates')
      .mockImplementation(() => new Promise<never>(() => {}));
    onTestFinished(() => read.mockRestore());

    await user.click(chip(/^Close friends 1$/));
    await waitFor(() => expect(names()).toBe('dora'));
    expect(read).toHaveBeenCalledWith(HASH, 'closeNotBack', expect.any(Number));
    expect(screen.getByRole('link', { name: 'Start one by one' })).toBeInTheDocument();
    expect(screen.queryByTestId('account-row-skeleton')).toBeNull();
    expect(screen.getByRole('switch')).toBeInTheDocument();
  });

  it('should close it when the reader opens another list, for good', async () => {
    await openPage();
    await user.click(chip(/^Close friends 1$/));
    await waitFor(() => expect(names()).toBe('dora'));

    await user.click(screen.getAllByRole('button', { name: /^Mutuals, 1/ })[0]!);
    await waitFor(() => expect(names()).toBe('egor'));
    expect(buttons()).toBeNull();
    await user.click(screen.getAllByRole('button', { name: /^Not following back, 4/ })[0]!);
    await waitFor(() => expect(names()).toBe('anna boris clara dora'));
  });

  it('should keep the search on a press, and name the list when nothing is found in it', async () => {
    await openPage();
    await user.type(screen.getByLabelText('Search usernames...'), 'clara');
    await waitFor(() => expect(names()).toBe('clara'));

    await user.click(chip(/^Over 3 years/));
    const offer = await screen.findByRole('button', { name: /whole file/i });
    expect(
      screen.getByText(/Followed for over 3 years, not following back/, {
        selector: 'main *, p, h2, h3',
      })
    ).toBeInTheDocument();

    await user.click(offer);
    await waitFor(() => expect(names()).toBe('clara'));
    expect(buttons()).toBeNull();
    expect(title()).toContain('5 accounts');
  });

  it('should hand the export the rows and the name of the open part', async () => {
    await openPage();
    expect(exportProps().reportListName).toBeNull();
    await user.click(chip(/^Close friends/));
    await waitFor(() => expect(names()).toBe('dora'));
    expect(exportProps()).toMatchObject({
      indices: [3],
      listName: 'Close friends not following back',
      reportListName: 'Close friends not following back',
      listState: 'settled',
    });
  });

  it('should offer the follows by date when the followers file is short, on the same buttons', async () => {
    caveats.truncated = 'followers';
    await store('followers');
    await openPage();
    const button = chip(/^Following: over 5 years 2$/);

    await user.click(button);
    await waitFor(() => expect(names()).toBe('anna egor'));
    expect(title()).toBe('Following 5+ years: 2');
    expect(button).toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-pressed', 'true');
    // The mutual one is here for the follow, so that is the date it shows.
    expect(screen.getAllByText(/^Following since/)).toHaveLength(2);
  });

  it('should work without the buttons when the sizes cannot be counted', async () => {
    const sizes = vi
      .spyOn(IndexedDBFilterEngine.prototype, 'readyMadeCounts')
      .mockRejectedValue(new Error('x'));
    onTestFinished(() => sizes.mockRestore());
    await openPage();
    expect(buttons()).toBeNull();
    expect(names()).toBe('anna boris clara dora');
  });

  it('should sort a part by its own date, and never the list before it by that date', async () => {
    const sorts = vi.spyOn(IndexedDBFilterEngine.prototype, 'sortByDate');
    onTestFinished(() => sorts.mockRestore());
    await openPage(['following']);
    await user.click(screen.getByRole('button', { name: /^Sort the list/ }));
    await user.click(await screen.findByRole('button', { name: /^Newest first/ }));
    // The mutual one shows the later of its two dates here.
    await waitFor(() => expect(names()).toBe('egor clara dora boris anna'));

    await user.click(chip(/^Over 5 years 2$/));
    await waitFor(() => expect(names().split(' ').sort()).toEqual(['anna', 'egor']));
    await waitFor(() => expect(sorts.mock.lastCall?.[0]).toHaveLength(2));
    expect(sorts.mock.calls.map(([indices, , by]) => [indices?.length, by ?? null])).toEqual([
      [5, null],
      [2, 'following'],
    ]);
  });

  it('should not keep the sample waiting for sizes it does not show', async () => {
    const sizes = vi
      .spyOn(IndexedDBFilterEngine.prototype, 'readyMadeCounts')
      .mockReturnValue(new Promise(() => {}) as never);
    const realTimeout = window.setTimeout;
    const timers = vi
      .spyOn(window, 'setTimeout')
      .mockImplementation(((run: () => void, ms?: number) =>
        ms === 1000 ? 0 : realTimeout(run, ms)) as typeof window.setTimeout);
    onTestFinished(() => {
      sizes.mockRestore();
      timers.mockRestore();
    });
    await openPage(['notFollowingBack'], true);
    expect(names()).toBe('anna boris clara dora');
  });
});
