import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import commonEN from '@/locales/en/common.json';
import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock({ ...resultsEN, ...commonEN }));

const state = vi.hoisted(() => ({
  isClient: true,
  file: { fileHash: 'page-hash', accountCount: 10, name: 'export.zip' } as Record<
    string,
    unknown
  > | null,
}));

vi.mock('@/hooks/useIsClient', () => ({ useIsClient: () => state.isClient }));
vi.mock('@/hooks/useResultsFile', () => ({ useResultsFile: () => state.file }));
vi.mock('@/hooks/useForgetDeletedFile', () => ({ useForgetDeletedFile: () => {} }));
// The gate's own suite covers the read and the answer; the pages prove only that it stands in front.
const notice = vi.hoisted(() => ({ state: 'none' as 'reading' | 'due' | 'none' }));
vi.mock('@/hooks/useIncompleteNotice', () => ({
  useIncompleteNotice: () => ({ state: notice.state, dismiss: () => {} }),
}));
vi.mock('@/components/IncompleteExportNotice', () => ({
  IncompleteExportNotice: () => <p>incomplete notice</p>,
}));

vi.mock('@/components/Hero', () => ({ Hero: () => <p>hero</p> }));
vi.mock('@/hooks/useUploadCaveats', () => ({
  useUploadCaveats: () => ({
    isRead: true,
    followRequestsUnreadable: false,
    unreadableOptionalBadges: [],
    truncatedRelationshipFile: 'no-skew',
    dateZones: null,
    datesStale: false,
  }),
}));

const noop = () => {};
vi.mock('@/hooks/useCleanupQueue', () => ({
  useCleanupQueue: () => ({
    isReady: true,
    queueReady: true,
    queueTotal: 40,
    queueProcessedCount: 3,
    countsByState: { total: 3 },
    queueCountsByState: {
      unfollowed: 3,
      removed: 0,
      followed: 0,
      cancelled: 0,
      blocked: 0,
      kept: 0,
      gone: 0,
      total: 3,
    },
    currentCandidate: {
      index: 1,
      username: 'build.jason23',
      dateSeconds: null,
      dateBadge: 'following',
      relation: { following: true, followers: false, pending: false },
    },
    quota: {
      usedToday: 3,
      freeLimit: 10,
      recommendedPace: 40,
      freeRemaining: 7,
      proExtraCount: 30,
      isPro: false,
      isYoungAccount: false,
      isFreeQuotaReached: false,
      isAtOrAbovePace: false,
    },
    stoppedForToday: false,
    paceConfirmedToday: false,
    lastMarkedUsername: null,
    marks: new Map(),
    pendingReturn: null,
    notices: {
      showInAppBrowser: false,
      dismissInAppBrowser: noop,
      showIosStorage: false,
      dismissIosStorage: noop,
    },
    notifyProfileOpened: noop,
    applyAction: async () => 'applied',
    undoMark: async () => {},
    stopForToday: noop,
    resumeToday: noop,
    confirmAbovePace: noop,
    dismissReturn: noop,
    keepReturnAcrossCheckout: noop,
    pauseAsk: noop,
  }),
}));

import { Component as CleanupPage } from '@/pages/CleanupPage';

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/cleanup']}>
      <CleanupPage />
    </MemoryRouter>
  );
}

describe('CleanupPage', () => {
  it('is the queue on its own page: back to results, one heading, the active card without a collapse', () => {
    state.isClient = true;
    state.file = { fileHash: 'page-hash', accountCount: 10, name: 'export.zip' };
    renderPage();

    expect(screen.getByRole('link', { name: 'Back to results' })).toHaveAttribute(
      'href',
      '/results'
    );
    expect(screen.getAllByText('Cleanup queue')).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Cleanup queue' })).toBeInTheDocument();
    expect(screen.getByText('Account 4 of 40')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open in Instagram/i })).toHaveAttribute(
      'href',
      'https://instagram.com/build.jason23'
    );
    expect(screen.queryByRole('button', { name: /Collapse/ })).not.toBeInTheDocument();
  });

  it('holds the queue back until the incomplete notice is answered', () => {
    state.isClient = true;
    state.file = { fileHash: 'page-hash', accountCount: 10, name: 'export.zip' };
    notice.state = 'due';
    renderPage();
    notice.state = 'none';

    expect(screen.getByText('incomplete notice')).toBeInTheDocument();
    expect(screen.queryByText('Cleanup queue')).not.toBeInTheDocument();
  });

  it('shows the Hero once hydrated with no file, and a placeholder before hydration', () => {
    state.isClient = true;
    state.file = null;
    const { unmount } = renderPage();
    expect(screen.getByText('hero')).toBeInTheDocument();
    unmount();

    state.isClient = false;
    const { container } = renderPage();
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
  });
});
