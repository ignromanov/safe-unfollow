import 'fake-indexeddb/auto';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AccountBadges } from '@/core/types';
import { MARKS_DATABASE, marksDB } from '@/lib/cleanup/marks-db';
import { forgetReturn, peekReturn } from '@/lib/cleanup/open-list';
import { indexedDBService } from '@/lib/indexeddb/indexeddb-service';
import { READY_MADE_LISTS, type ReadyMadeId } from '@/lib/results/ready-made';
import commonEN from '@/locales/en/common.json';
import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock({ ...resultsEN, ...commonEN }));

const mocks = vi.hoisted(() => ({
  openProSheet: vi.fn(),
  caveats: {
    isRead: true,
    followRequestsUnreadable: false,
    unreadableOptionalBadges: [],
    truncatedRelationshipFile: 'no-skew' as 'no-skew' | 'followers' | 'following',
    dateZones: { following: 'utc', followers: 'utc', pending: 'utc' },
    datesStale: false,
  },
}));

vi.mock('@/lib/pro/pro-sheet-opener', () => ({ openProSheet: mocks.openProSheet }));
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
vi.mock('@/hooks/useUploadCaveats', () => ({
  useUploadCaveats: () => mocks.caveats,
}));

import { CleanupQueueSection } from '@/components/cleanup/CleanupQueueSection';

const HASH = 'section-hash';
const OLD_FOLLOW_BASE = Math.floor(Date.now() / 1000) - 400 * 86_400;
const name = (i: number) => `nfb_${String(i).padStart(2, '0')}`;

function deleteMarksDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(MARKS_DATABASE);
    req.onsuccess = () => resolve();
    req.onblocked = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function seed(): Promise<void> {
  const accounts: AccountBadges[] = Array.from({ length: 15 }, (_, i) => ({
    username: name(i),
    badges: { following: OLD_FOLLOW_BASE + i * 60, notFollowingBack: true },
  }));
  await indexedDBService.saveFileMetadata({
    fileHash: HASH,
    fileName: 's.zip',
    fileSize: 1024,
    uploadDate: new Date('2026-06-01T12:00:00Z'),
    accountCount: accounts.length,
    lastAccessed: Date.now(),
    version: 2,
  });
  await indexedDBService.storeAllAccounts(HASH, accounts, { following: 'utc' });
}

function renderSection() {
  return render(
    <MemoryRouter>
      <CleanupQueueSection fileHash={HASH} />
    </MemoryRouter>
  );
}

describe('CleanupQueueSection with the real queue hook', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    Object.assign(mocks.caveats, { isRead: true, truncatedRelationshipFile: 'no-skew' });
    localStorage.clear();
    sessionStorage.clear();
    marksDB.close();
    await deleteMarksDatabase();
    await seed();
  });

  afterEach(async () => {
    marksDB.close();
    await indexedDBService.clearFile(HASH).catch(() => {});
    indexedDBService.clearCaches();
    vi.restoreAllMocks();
  });

  it('opens Pro with the daily free limit once the 10th Unfollow is in, and stores no 11th', async () => {
    const user = userEvent.setup();
    for (let i = 0; i < 9; i++) await marksDB.putMark(name(i), 'unfollowed');
    renderSection();

    await user.click(await screen.findByRole('button', { name: 'Unfollowed' }));

    const upgrade = await screen.findByRole('button', {
      name: resultsEN.cleanup.quotaReached.continueToday,
    });
    expect(screen.queryByRole('button', { name: 'Unfollowed' })).not.toBeInTheDocument();
    expect(mocks.openProSheet).not.toHaveBeenCalled();

    await user.click(upgrade);

    expect(mocks.openProSheet).toHaveBeenCalledTimes(1);
    expect(mocks.openProSheet).toHaveBeenCalledWith('quota', undefined, 10);
    const stored = await marksDB.getAllMarks();
    expect(stored.size).toBe(10);
    expect(stored.has(name(10))).toBe(false);
  });

  it('stays on the same account and says so when the mark cannot be saved', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(marksDB, 'putMark').mockRejectedValue(new Error('quota exceeded'));
    const user = userEvent.setup();
    renderSection();

    expect(await screen.findByText('@nfb_00')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Unfollowed' }));

    const message = await screen.findByText(resultsEN.cleanup.saveFailed);
    expect(message.closest('[role="status"]')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByText('@nfb_00')).toBeInTheDocument();
    expect(screen.getByText('Account 1 of 15')).toBeInTheDocument();
    expect(screen.queryByText('Unfollowed', { selector: '[data-mark]' })).not.toBeInTheDocument();
    expect((await marksDB.getAllMarks()).size).toBe(0);
  });

  it.each([
    ['followers', resultsEN.caveat.truncated.cleanupShort],
    ['following', resultsEN.caveat.truncated.cleanupShortFollowing],
  ] as const)('warns above the queue when the %s file is short', async (verdict, line) => {
    mocks.caveats.truncatedRelationshipFile = verdict;
    renderSection();

    const notice = screen.getByText(line).closest('[role="status"]')!;
    const account = await screen.findByText(/^@nfb_/);
    expect(notice.compareDocumentPosition(account) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  });

  it('holds the notice back until the upload record has been read', () => {
    Object.assign(mocks.caveats, { isRead: false, truncatedRelationshipFile: 'followers' });
    renderSection();

    expect(screen.queryByText(resultsEN.caveat.truncated.followers.title)).toBeNull();
  });

  it('tells the reader progress will not be kept when the saved marks cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(marksDB, 'getAllMarks').mockRejectedValue(new Error('blocked'));
    renderSection();

    expect(await screen.findByText(resultsEN.cleanup.marksUnavailable)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('@nfb_00')).toBeInTheDocument());
  });

  describe('the queue of a ready-made list', () => {
    const LISTS_HASH = 'section-lists-hash';
    const YEAR = 365 * 86_400;
    const ago = (seconds: number) => Math.floor(Date.now() / 1000) - seconds;
    const INTROS: Record<ReadyMadeId, string> = {
      notBackOver3y: resultsEN.cleanup.page.intro,
      closeNotBack: resultsEN.cleanup.page.introBy.plain,
      notBackLast30d: resultsEN.cleanup.page.introBy.followNewest,
      followedLast30d: resultsEN.cleanup.page.introBy.followNewest,
      followedOver5y: resultsEN.cleanup.page.intro,
      unfollowedStillFollows: resultsEN.cleanup.page.introBy.plain,
      followerOver3y: resultsEN.cleanup.page.introBy.followerOldest,
      followerLast30d: resultsEN.cleanup.page.introBy.followerNewest,
      pendingOver1y: resultsEN.cleanup.page.introBy.requestOldest,
    };

    const openList = (id: string | null) => {
      if (id !== null) sessionStorage.setItem('su-cleanup-list', id);
      return render(
        <MemoryRouter>
          <CleanupQueueSection fileHash={LISTS_HASH} />
        </MemoryRouter>
      );
    };
    const title = () => screen.getByRole('heading', { level: 1 }).textContent;
    const answers = () =>
      Array.from(
        screen.getByRole('dialog').querySelectorAll<HTMLElement>('[data-answer]'),
        el => el.dataset.answer
      );
    const comeBack = () =>
      act(() => {
        window.dispatchEvent(new Event('blur'));
        window.dispatchEvent(new Event('focus'));
      });

    beforeEach(async () => {
      forgetReturn();
      const accounts: AccountBadges[] = [
        {
          username: 'old_mutual',
          badges: { following: ago(7 * YEAR), followers: ago(7 * YEAR), mutuals: true },
        },
        { username: 'old_oneway', badges: { following: ago(6 * YEAR), notFollowingBack: true } },
        { username: 'asked', badges: { pending: ago(2 * YEAR) } },
        // The dates are counted from the newest one in the export.
        { username: 'fresh', badges: { following: ago(86_400), notFollowingBack: true } },
      ];
      await indexedDBService.saveFileMetadata({
        fileHash: LISTS_HASH,
        fileName: 'l.zip',
        fileSize: 1024,
        uploadDate: new Date(),
        accountCount: accounts.length,
        lastAccessed: Date.now(),
        version: 2,
        truncatedRelationshipFile: 'no-skew',
      });
      await indexedDBService.storeAllAccounts(LISTS_HASH, accounts, {
        following: 'utc',
        followers: 'utc',
        pending: 'utc',
      });
    });
    afterEach(async () => {
      await indexedDBService.clearFile(LISTS_HASH).catch(() => {});
    });

    it.each(READY_MADE_LISTS.map(({ id }) => id))('names the list it goes through: %s', id => {
      openList(id);
      expect(title()).toBe(resultsEN.lists.readyMade.name[id]);
      expect(screen.getByText(INTROS[id])).toBeInTheDocument();
    });

    it('keeps the heading and the intro of the whole list', () => {
      openList(null);
      expect(title()).toBe(resultsEN.cleanup.queue.heading);
      expect(screen.getByText(resultsEN.cleanup.page.intro)).toBeInTheDocument();
    });

    it('asks with the real relation', async () => {
      const user = userEvent.setup();
      const mutual = openList('followedOver5y');
      expect(await screen.findByText('@old_mutual')).toBeInTheDocument();
      expect(screen.getByText('Mutuals')).toBeInTheDocument();
      await user.click(screen.getByRole('link', { name: /Open in Instagram/ }));
      comeBack();
      await screen.findByRole('dialog');
      expect(answers()).toEqual(expect.arrayContaining(['unfollowed', 'removed']));
      mutual.unmount();

      openList('pendingOver1y');
      expect(await screen.findByText('@asked')).toBeInTheDocument();
      await user.click(screen.getByRole('link', { name: /Open in Instagram/ }));
      comeBack();
      await screen.findByRole('dialog');
      expect(answers()).toContain('cancelled');
      expect(answers()).not.toContain('followed');
    });

    it('goes on with the same list after a reload', async () => {
      const first = openList('followedOver5y');
      expect(await screen.findByText('Account 1 of 2')).toBeInTheDocument();
      first.unmount();
      openList(null);
      expect(title()).toBe(resultsEN.lists.readyMade.name.followedOver5y);
      expect(await screen.findByText('Account 1 of 2')).toBeInTheDocument();
      expect(peekReturn(LISTS_HASH)).toBe('followedOver5y');
    });

    it('sums up only this list', async () => {
      await marksDB.putMark('old_mutual', 'unfollowed');
      await marksDB.putMark('old_oneway', 'unfollowed');
      await marksDB.putMark('asked', 'cancelled');
      openList('pendingOver1y');
      expect(await screen.findByText('1 requests cancelled')).toBeInTheDocument();
      expect(screen.queryByText(/unfollowed/)).toBeNull();
    });

    it('still counts what was marked in another list once the reader stops for today', async () => {
      const user = userEvent.setup();
      for (let i = 0; i < 9; i++) await marksDB.putMark(name(i), 'unfollowed');
      await marksDB.putMark('old_oneway', 'unfollowed');
      const first = openList('followedOver5y');
      await user.click(
        await screen.findByRole('button', {
          name: resultsEN.cleanup.quotaReached.comeBackTomorrow,
        })
      );
      first.unmount();

      openList('pendingOver1y');
      expect(await screen.findByText(resultsEN.cleanup.doneForToday.title)).toBeInTheDocument();
      expect(screen.getByText(/^1 marked\./)).toBeInTheDocument();
    });

    it('says so when the list is empty', async () => {
      openList('closeNotBack');
      expect(await screen.findByText(resultsEN.cleanup.page.emptyList)).toBeInTheDocument();
    });

    it('shows the short-file notice only for the whole list', async () => {
      mocks.caveats.truncatedRelationshipFile = 'followers';
      const list = openList('followedOver5y');
      await screen.findByText('Account 1 of 2');
      expect(screen.queryByText(resultsEN.caveat.truncated.cleanupShort)).toBeNull();
      list.unmount();
      sessionStorage.clear();
      openList(null);
      expect(screen.getByText(resultsEN.caveat.truncated.cleanupShort)).toBeInTheDocument();
    });
  });
});
