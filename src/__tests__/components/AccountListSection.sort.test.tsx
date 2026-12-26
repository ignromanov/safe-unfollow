import 'fake-indexeddb/auto';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AccountBadges, BadgeKey } from '@/core/types';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { registerProSheetOpener, resetProSheetOpener } from '@/lib/pro/pro-sheet-opener';
import { useAppStore } from '@/lib/store';
import { initRealI18n } from '@tests/utils/real-i18n';

vi.unmock('react-i18next');

// jsdom has no layout, so the real virtualizer would draw no rows.
const scrollToOffset = vi.hoisted(() => vi.fn());
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getTotalSize: () => count * 92,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({ key: index, index, start: index * 92 })),
    measureElement: () => {},
    scrollToOffset,
  }),
}));

// No worker in jsdom: the page falls back to the real engine on the main thread.
vi.mock('@/hooks/useFilterWorker', () => ({
  useFilterWorker: () => ({ isReady: false, hasError: true, retry: () => {} }),
}));

const pro = vi.hoisted(() => ({ isUnlocked: true }));
vi.mock('@/hooks/useProExport', () => ({
  useProExport: () => ({
    isEnabled: true,
    isUnlocked: pro.isUnlocked,
    checkoutState: 'idle' as const,
    startCheckout: () => {},
    resetCheckout: () => {},
  }),
}));

import { AccountListSection } from '@/components/AccountListSection';

const DAY = 86_400;
const NOON = 19_700 * DAY + DAY / 2;
const HASH = 'sort-page';

const ACCOUNTS: AccountBadges[] = [
  { username: 'anna', badges: { following: NOON, notFollowingBack: true } },
  { username: 'boris', badges: { following: NOON - 2 * DAY, notFollowingBack: true } },
  { username: 'clara', badges: { following: true, notFollowingBack: true } },
  { username: 'dora', badges: { following: NOON + DAY, notFollowingBack: true } },
  { username: 'egor', badges: { close: true } },
  { username: 'fred', badges: { close: true } },
];

const names = () =>
  screen
    .queryAllByText(/^@/)
    .map(row => row.textContent!.slice(1))
    .join(' ');

async function openPage(filters: BadgeKey[], isSample = false) {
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
  await waitFor(() => expect(names()).not.toBe(''), { timeout: 5000 });
}

const user = userEvent.setup();
const sortButton = () => screen.getByRole('button', { name: /^Sort the list/ });

/** Opens the sheet and waits for the date orders, which come with the answer about the list. */
async function openSort() {
  await user.click(sortButton());
  return screen.findByRole('dialog', { name: 'Sort the list' });
}

async function sortBy(name: RegExp) {
  await openSort();
  await user.click(await screen.findByRole('button', { name }));
}

describe('sorting the open list', () => {
  beforeAll(initRealI18n);

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.stubEnv('VITE_DODO_CHECKOUT_URL', 'https://checkout.example');
    pro.isUnlocked = true;
    localStorage.clear();
    sessionStorage.clear();
    await indexedDBService.saveFileMetadata({
      fileHash: HASH,
      fileName: 'export.zip',
      fileSize: 1,
      uploadDate: new Date(),
      accountCount: ACCOUNTS.length,
      lastAccessed: Date.now(),
      version: 2,
    });
    await indexedDBService.storeAllAccounts(HASH, ACCOUNTS, { following: 'utc' });
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    resetProSheetOpener();
    await indexedDBService.clearFile(HASH);
    indexedDBService.clearCaches();
  });

  it('puts the rows in the order of their dates, says where the undated are, and starts at the top', async () => {
    await openPage(['notFollowingBack']);
    expect(names()).toBe('anna boris clara dora');

    await sortBy(/Newest first/);
    await waitFor(() => expect(names()).toBe('dora anna boris clara'));
    expect(sortButton()).toHaveAccessibleName('Sort the list: Newest first');
    expect(screen.getByText('Accounts without a date are at the end.')).toBeInTheDocument();
    expect(scrollToOffset).toHaveBeenLastCalledWith(0);

    await sortBy(/Oldest first/);
    await waitFor(() => expect(names()).toBe('boris anna dora clara'));
  });

  it('turns everyone in the file round for Z to A', async () => {
    await openPage([]);
    await user.click(
      (await screen.findAllByRole('button', { name: /^Everyone in this file/ }))[0]!
    );
    await waitFor(() => expect(names()).toBe('anna boris clara dora egor fred'));
    await sortBy(/^Z to A$/);
    expect(names()).toBe('fred egor dora clara boris anna');
  });

  it('offers no date order for a list without dates', async () => {
    await openPage(['close']);
    const sheet = await openSort();
    // The engine has answered for the list by the time its rows are drawn and a frame has passed.
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(within(sheet).queryByRole('button', { name: /first/ })).toBeNull();
  });

  it('offers no date order on the sample', async () => {
    await openPage(['notFollowingBack'], true);
    const sheet = await openSort();
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(within(sheet).queryByRole('button', { name: /first/ })).toBeNull();
    expect(within(sheet).getByRole('button', { name: 'Z to A' })).toBeInTheDocument();
  });

  it('leaves the rows alone and opens the Pro sheet for a reader without Pro', async () => {
    pro.isUnlocked = false;
    const opened = vi.fn();
    registerProSheetOpener(opened);
    await openPage(['notFollowingBack']);
    await sortBy(/Newest first/);
    await waitFor(() => expect(opened).toHaveBeenCalledWith({ kind: 'sheet', source: 'sort' }));
    expect(names()).toBe('anna boris clara dora');
    expect(sortButton()).toHaveAccessibleName('Sort the list: A to Z');
  });
});
