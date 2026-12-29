import 'fake-indexeddb/auto';
import { configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AccountBadges } from '@/core/types';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { registerProSheetOpener, resetProSheetOpener } from '@/lib/pro/pro-sheet-opener';
import { useAppStore } from '@/lib/store';
import { initRealI18n } from '@tests/utils/real-i18n';

vi.unmock('react-i18next');

// The whole page redraws on every press; a busy CI runner can need more than the default second.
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

vi.mock('@/hooks/useUploadCaveats', () => ({
  useUploadCaveats: () => ({
    isRead: true,
    followRequestsUnreadable: false,
    truncatedRelationshipFile: 'no-skew',
    dateZones: { following: 'utc' },
    datesStale: false,
  }),
}));

vi.mock('@/components/export/ResultsExportControls', () => ({
  ResultsExportControls: () => null,
}));

const pro = vi.hoisted(() => ({ isUnlocked: false }));
vi.mock('@/hooks/useProExport', () => ({
  useProExport: () => ({
    isEnabled: true,
    isUnlocked: pro.isUnlocked,
    checkoutState: 'idle' as const,
    startCheckout: () => {},
    resetCheckout: () => {},
  }),
}));
vi.mock('@/hooks/useEdition', () => ({ useEdition: () => 'sold' }));

import { AccountListSection } from '@/components/AccountListSection';

const DAY = 86_400;
const HASH = 'ready-made-lock-page';
const LONG = 31;
const ago = (days: number) => Math.floor(Date.now() / 1000) - days * DAY;

/** 31 followed for over 3 years, and 2 close friends followed lately. */
const ACCOUNTS: AccountBadges[] = [
  ...Array.from({ length: LONG }, (_, i) => ({
    username: `old${String(i).padStart(2, '0')}`,
    badges: { following: ago(4 * 366), notFollowingBack: true as const },
  })),
  ...['zoe', 'zora'].map(username => ({
    username,
    badges: { following: ago(5), notFollowingBack: true as const, close: true as const },
  })),
];

const names = () => screen.queryAllByText(/^@/).map(row => row.textContent!.slice(1));
const user = userEvent.setup();
const chip = (name: RegExp) =>
  within(screen.getByRole('group', { name: 'Ready-made lists' })).getByRole('button', { name });
const lock = () => screen.queryByRole('button', { name: /^Open the whole list \(31\) with Pro$/ });

async function openPage() {
  useAppStore.getState().setFilters(new Set(['notFollowingBack']));
  render(
    <MemoryRouter initialEntries={['/results']}>
      <AccountListSection fileHash={HASH} accountCount={ACCOUNTS.length} filename="export.zip" />
    </MemoryRouter>
  );
  await waitFor(() => expect(names()).toHaveLength(ACCOUNTS.length));
}

describe('a long ready-made list without Pro', () => {
  beforeAll(initRealI18n);

  beforeEach(async () => {
    pro.isUnlocked = false;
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
      truncatedRelationshipFile: 'no-skew',
    });
    await indexedDBService.storeAllAccounts(HASH, ACCOUNTS, { following: 'utc' });
  });

  afterEach(async () => {
    resetProSheetOpener();
    await indexedDBService.clearFile(HASH);
    indexedDBService.clearCaches();
  });

  it('should show its size and the first 3 names, and lead to the Pro sheet', async () => {
    const opened = vi.fn();
    registerProSheetOpener(opened);
    await openPage();
    expect(lock()).toBeNull();

    await user.click(chip(/^Over 3 years 31$/));
    await waitFor(() => expect(names()).toEqual(['old00', 'old01', 'old02']));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Following 3+ years: 31');
    expect(screen.getByText('Free shows the first 3 names of a long list.')).toBeInTheDocument();

    await user.click(lock()!);
    expect(opened).toHaveBeenCalledWith({ kind: 'sheet', source: 'lists' });
  });

  it('should keep the list it is a part of free in full', async () => {
    await openPage();
    await user.click(chip(/^Over 3 years/));
    await waitFor(() => expect(names()).toHaveLength(3));

    await user.click(chip(/^Over 3 years/));
    await waitFor(() => expect(names()).toHaveLength(ACCOUNTS.length));
    expect(lock()).toBeNull();
  });

  it('should open a short list whole', async () => {
    await openPage();
    await user.click(chip(/^Close friends 2$/));
    await waitFor(() => expect(names()).toEqual(['zoe', 'zora']));
    expect(lock()).toBeNull();
  });

  it('should cut a search in it to the same 3 names, and offer nothing when all are shown', async () => {
    await openPage();
    await user.click(chip(/^Over 3 years/));
    await waitFor(() => expect(names()).toHaveLength(3));

    await user.type(screen.getByLabelText('Search usernames...'), 'old1');
    await waitFor(() => expect(names()).toEqual(['old10', 'old11', 'old12']));
    expect(lock()).toBeInTheDocument();

    await user.type(screen.getByLabelText('Search usernames...'), '5');
    await waitFor(() => expect(names()).toEqual(['old15']));
    expect(lock()).toBeNull();
  });

  it('should open whole with Pro', async () => {
    pro.isUnlocked = true;
    await openPage();
    await user.click(chip(/^Over 3 years/));
    await waitFor(() => expect(names()).toHaveLength(LONG));
    expect(lock()).toBeNull();
  });
});
