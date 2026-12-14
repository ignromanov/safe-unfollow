import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import commonEN from '@/locales/en/common.json';
import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock({ ...resultsEN, ...commonEN }));

const viewport = vi.hoisted(() => ({ desktop: false }));
vi.mock('@/hooks/useMinWidth', () => ({ useMinWidth: () => viewport.desktop }));

import { ResultsCleanupCard } from '@/components/results/ResultsCleanupOverlay';
import type { UseCleanupQueueResult } from '@/hooks/useCleanupQueue';

const cleanup = {
  isReady: true,
  queueTotal: 3,
  queueProcessedCount: 0,
  countsByState: { unfollowed: 0, removed: 0, followed: 0, blocked: 0, kept: 0, gone: 0, total: 0 },
  currentCandidate: { index: 0, username: 'build.jason23', followedAtSeconds: null },
  quota: {
    usedToday: 0,
    freeLimit: 10,
    recommendedPace: 40,
    freeRemaining: 10,
    proExtraCount: 30,
    isPro: false,
    isYoungAccount: false,
    isFreeQuotaReached: false,
    isAtOrAbovePace: false,
  },
  isExpanded: false,
  stoppedForToday: false,
  paceConfirmedToday: false,
  lastMarkedUsername: null,
  marks: new Map(),
  notices: {
    showInAppBrowser: false,
    dismissInAppBrowser: vi.fn(),
    showIosStorage: false,
    dismissIosStorage: vi.fn(),
  },
} as unknown as UseCleanupQueueResult;

describe('ResultsCleanupCard slot', () => {
  it('renders after the list in a single column and nowhere in the sidebar', () => {
    viewport.desktop = false;
    const { rerender } = render(
      <ResultsCleanupCard enabled cleanup={cleanup} dateZones={null} slot="afterList" />
    );
    expect(screen.getByText('Cleanup queue')).toBeInTheDocument();

    rerender(<ResultsCleanupCard enabled cleanup={cleanup} dateZones={null} slot="sidebar" />);
    expect(screen.queryByText('Cleanup queue')).not.toBeInTheDocument();
  });

  it('renders in the sidebar on a desktop and not after the list', () => {
    viewport.desktop = true;
    const { rerender } = render(
      <ResultsCleanupCard enabled cleanup={cleanup} dateZones={null} slot="sidebar" />
    );
    expect(screen.getByText('Cleanup queue')).toBeInTheDocument();

    rerender(<ResultsCleanupCard enabled cleanup={cleanup} dateZones={null} slot="afterList" />);
    expect(screen.queryByText('Cleanup queue')).not.toBeInTheDocument();
  });
});
