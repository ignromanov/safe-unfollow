import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import commonEN from '@/locales/en/common.json';
import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock({ ...resultsEN, ...commonEN }));

import { CleanupListBar } from '@/components/cleanup/CleanupListBar';
import {
  CleanupQueueCard,
  type CleanupQueueCardProps,
} from '@/components/cleanup/CleanupQueueCard';
import { DailyQuotaBar } from '@/components/cleanup/DailyQuotaBar';
import type { DailyQuotaSnapshot } from '@/lib/cleanup/quota';

function makeQuota(overrides: Partial<DailyQuotaSnapshot> = {}): DailyQuotaSnapshot {
  return {
    usedToday: 4,
    freeLimit: 10,
    recommendedPace: 40,
    freeRemaining: 6,
    proExtraCount: 30,
    isPro: false,
    isYoungAccount: false,
    isFreeQuotaReached: false,
    isAtOrAbovePace: false,
    ...overrides,
  };
}

function makeCardProps(overrides: Partial<CleanupQueueCardProps> = {}): CleanupQueueCardProps {
  return {
    isReady: true,
    queueTotal: 218,
    queueProcessedCount: 36,
    countsByState: { unfollowed: 30, kept: 5, gone: 1, total: 36 },
    currentCandidate: {
      index: 12,
      username: 'build.jason23',
      followedAtSeconds: 1_615_000_000,
    },
    dateZones: { following: 'utc' },
    quota: makeQuota(),
    isExpanded: true,
    stoppedForToday: false,
    lastMarkedUsername: null,
    notices: {
      showInAppBrowser: false,
      dismissInAppBrowser: vi.fn(),
      showIosStorage: false,
      dismissIosStorage: vi.fn(),
    },
    onExpand: vi.fn(),
    onCollapse: vi.fn(),
    onOpenProfile: vi.fn(),
    onAction: vi.fn(),
    onUndo: vi.fn(),
    onUpgrade: vi.fn(),
    onStopForToday: vi.fn(),
    onResumeToday: vi.fn(),
    ...overrides,
  };
}

describe('CleanupQueueCard', () => {
  it('returns null when not ready or when queueTotal is 0', () => {
    const { container: notReady } = render(
      <CleanupQueueCard {...makeCardProps({ isReady: false })} />
    );
    expect(notReady.firstChild).toBeNull();

    const { container: empty } = render(<CleanupQueueCard {...makeCardProps({ queueTotal: 0 })} />);
    expect(empty.firstChild).toBeNull();
  });

  it('renders the compact summary state and expands when clicking Start one by one', async () => {
    const user = userEvent.setup();
    const props = makeCardProps({ isExpanded: false, queueProcessedCount: 0 });
    render(<CleanupQueueCard {...props} />);

    expect(screen.getByText('Cleanup queue')).toBeInTheDocument();
    expect(screen.getByText('0 of 218 • 6 free left')).toBeInTheDocument();

    const startBtn = screen.getByRole('button', { name: 'Start one by one' });
    expect(startBtn.className).toMatch(/min-h-(?:11|12)/);
    await user.click(startBtn);
    expect(props.onExpand).toHaveBeenCalledTimes(1);
  });

  it('renders active one-by-one card with real https instagram link, translate="no" handle, >= 44px controls, and SafeUnfollow.app disclosure', async () => {
    const user = userEvent.setup();
    const props = makeCardProps({
      lastMarkedUsername: 'emilyski.ig',
      notices: {
        showInAppBrowser: true,
        dismissInAppBrowser: vi.fn(),
        showIosStorage: true,
        dismissIosStorage: vi.fn(),
      },
    });
    render(<CleanupQueueCard {...props} />);

    // Real <a> link to https://instagram.com/... (never instagram://)
    const profileLink = screen.getByRole('link', { name: /Open in Instagram/i });
    expect(profileLink).toHaveAttribute('href', 'https://instagram.com/build.jason23');
    expect(profileLink).toHaveAttribute('target', '_blank');
    expect(profileLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(profileLink.getAttribute('href')).not.toContain('instagram://');
    expect(profileLink).toHaveTextContent('opens in a new tab');
    expect(profileLink.className).toMatch(/min-h-(?:11|12)/);

    await user.click(profileLink);
    expect(props.onOpenProfile).toHaveBeenCalledWith('build.jason23');

    // Handle carries translate="no"
    const handle = screen.getByText('@build.jason23');
    expect(handle).toHaveAttribute('translate', 'no');

    // Dated subline
    expect(screen.getByText(/Following since .+ • not following back/)).toBeInTheDocument();

    // 4 action buttons with >= 44px touch target classes
    const unfollowedBtn = screen.getByRole('button', { name: 'Unfollowed' });
    const keepBtn = screen.getByRole('button', { name: 'Keep' });
    const laterBtn = screen.getByRole('button', { name: 'Later' });
    const goneBtn = screen.getByRole('button', { name: 'Account gone' });

    for (const btn of [unfollowedBtn, keepBtn, laterBtn, goneBtn]) {
      expect(btn).toHaveAttribute('type', 'button');
      expect(btn.className).toMatch(/min-h-(?:11|12)/);
    }
    // 3-column grid buttons allow multi-line wrapping without overflowing a fixed height
    for (const btn of [unfollowedBtn, keepBtn, laterBtn]) {
      expect(btn.className).toContain('h-auto');
      expect(btn.className).toContain('sm:h-auto');
    }

    await user.click(unfollowedBtn);
    expect(props.onAction).toHaveBeenCalledWith('build.jason23', 'unfollowed');

    await user.click(keepBtn);
    expect(props.onAction).toHaveBeenCalledWith('build.jason23', 'kept');

    await user.click(laterBtn);
    expect(props.onAction).toHaveBeenCalledWith('build.jason23', 'later');

    await user.click(goneBtn);
    expect(props.onAction).toHaveBeenCalledWith('build.jason23', 'gone');

    // Undo button with translate="no" on previous handle
    const undoBtn = screen.getByRole('button', { name: /Undo @emilyski\.ig/i });
    expect(undoBtn.querySelector('[translate="no"]')).toHaveTextContent('@emilyski.ig');
    await user.click(undoBtn);
    expect(props.onUndo).toHaveBeenCalledWith('emilyski.ig');

    // Full domain disclosure
    expect(
      screen.getByText('SafeUnfollow.app never unfollows for you. Your marks stay in this browser.')
    ).toBeInTheDocument();

    // Platform notices visible and dismissible
    expect(screen.getByText(/Instagram app/i)).toBeInTheDocument();
    expect(screen.getByText(/4 weeks/i)).toBeInTheDocument();
    const dismissButtons = screen.getAllByRole('button', { name: 'Dismiss notice' });
    expect(dismissButtons).toHaveLength(2);
    await user.click(dismissButtons[0]!);
    expect(props.notices.dismissInAppBrowser).toHaveBeenCalledTimes(1);
    await user.click(dismissButtons[1]!);
    expect(props.notices.dismissIosStorage).toHaveBeenCalledTimes(1);
  });

  it('falls back to undated subline when followedAtSeconds or dateZones.following is absent', () => {
    render(
      <CleanupQueueCard
        {...makeCardProps({
          currentCandidate: { index: 1, username: 'mattcoffee_co', followedAtSeconds: null },
          dateZones: null,
        })}
      />
    );

    expect(screen.getByText('Not following back')).toBeInTheDocument();
  });

  it('renders free-quota-reached screen with Continue today and Come back tomorrow', async () => {
    const user = userEvent.setup();
    const props = makeCardProps({
      quota: makeQuota({
        usedToday: 10,
        freeRemaining: 0,
        isFreeQuotaReached: true,
      }),
    });
    render(<CleanupQueueCard {...props} />);

    expect(screen.getByText('That is 10 of 10 for today')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Continue now with Pro, or come back tomorrow: the queue continues where you stopped.'
      )
    ).toBeInTheDocument();

    const continueBtn = screen.getByRole('button', { name: 'Continue today' });
    const tomorrowBtn = screen.getByRole('button', { name: 'Come back tomorrow' });
    expect(continueBtn.className).toMatch(/min-h-(?:11|12)/);
    expect(tomorrowBtn.className).toMatch(/min-h-(?:11|12)/);

    await user.click(continueBtn);
    expect(props.onUpgrade).toHaveBeenCalledTimes(1);

    await user.click(tomorrowBtn);
    expect(props.onStopForToday).toHaveBeenCalledTimes(1);
  });

  it('renders the Done for today screen when stoppedForToday is true', async () => {
    const user = userEvent.setup();
    const props = makeCardProps({ stoppedForToday: true, queueProcessedCount: 37 });
    render(<CleanupQueueCard {...props} />);

    expect(screen.getByText('Done for today')).toBeInTheDocument();
    expect(
      screen.getByText('37 marked. The queue continues tomorrow where you stopped.')
    ).toBeInTheDocument();

    const openBtn = screen.getByRole('button', { name: 'Open queue' });
    await user.click(openBtn);
    expect(props.onResumeToday).toHaveBeenCalledTimes(1);
  });

  it('opens the active queue card at free cap when bypassQuotaGate is true', async () => {
    const user = userEvent.setup();
    const props = makeCardProps({
      bypassQuotaGate: true,
      quota: makeQuota({
        usedToday: 10,
        freeRemaining: 0,
        isFreeQuotaReached: true,
      }),
    });
    render(<CleanupQueueCard {...props} />);

    expect(screen.queryByText('That is 10 of 10 for today')).not.toBeInTheDocument();
    expect(screen.getByText('@build.jason23')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Keep' }));
    expect(props.onAction).toHaveBeenCalledWith('build.jason23', 'kept');

    await user.click(screen.getByRole('button', { name: 'Unfollowed' }));
    expect(props.onAction).toHaveBeenCalledWith('build.jason23', 'unfollowed');
  });

  it('renders the all-complete screen when currentCandidate is null', () => {
    render(
      <CleanupQueueCard
        {...makeCardProps({
          queueTotal: 10,
          queueProcessedCount: 10,
          currentCandidate: null,
        })}
      />
    );

    expect(screen.getByText('All 10 accounts reviewed')).toBeInTheDocument();
  });

  it('renders DailyQuotaBar for free, Pro, and young accounts', () => {
    const { rerender } = render(<DailyQuotaBar quota={makeQuota()} />);
    expect(screen.getByText('4 of 40 today')).toBeInTheDocument();
    expect(screen.getByText('6 free left')).toBeInTheDocument();
    expect(screen.getByText('30 more unlock with Pro')).toBeInTheDocument();
    expect(
      screen.getByText(
        '40 is the recommended daily pace, not an Instagram limit. Keep and gone marks do not count.'
      )
    ).toBeInTheDocument();

    // Young account
    rerender(
      <DailyQuotaBar
        quota={makeQuota({
          usedToday: 3,
          freeLimit: 5,
          recommendedPace: 20,
          freeRemaining: 2,
          proExtraCount: 15,
          isYoungAccount: true,
        })}
      />
    );
    expect(screen.getByText('3 of 20 today')).toBeInTheDocument();
    expect(screen.getByText('2 free left')).toBeInTheDocument();
    expect(screen.getByText('15 more unlock with Pro')).toBeInTheDocument();
    expect(
      screen.getByText(/earliest follow in this file is under 6 months old/i)
    ).toBeInTheDocument();

    // Pro account
    rerender(
      <DailyQuotaBar
        quota={makeQuota({
          usedToday: 27,
          isPro: true,
          isYoungAccount: false,
        })}
      />
    );
    expect(screen.getByText('27 of 40 today')).toBeInTheDocument();
    expect(screen.getByText('Recommended pace')).toBeInTheDocument();
    expect(screen.queryByText(/unlock with Pro/i)).not.toBeInTheDocument();
  });

  it('renders CleanupListBar only when marks exist and toggles aria-pressed', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    const { container, rerender } = render(
      <CleanupListBar
        countsByState={{ unfollowed: 0, kept: 0, gone: 0, total: 0 }}
        hideProcessed={true}
        onToggleHideProcessed={onToggle}
      />
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <CleanupListBar
        countsByState={{ unfollowed: 2, kept: 1, gone: 1, total: 4 }}
        hideProcessed={true}
        onToggleHideProcessed={onToggle}
      />
    );

    const toggleBtn = screen.getByRole('button', { name: 'Show marked (4)' });
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'true');
    expect(toggleBtn.className).toContain('min-h-11');
    expect(screen.getByText(/2 unfollowed/)).toBeInTheDocument();
    expect(screen.getByText(/1 kept/)).toBeInTheDocument();
    expect(screen.getByText(/1 gone/)).toBeInTheDocument();

    await user.click(toggleBtn);
    expect(onToggle).toHaveBeenCalledWith(false);

    rerender(
      <CleanupListBar
        countsByState={{ unfollowed: 2, kept: 1, gone: 1, total: 4 }}
        hideProcessed={false}
        onToggleHideProcessed={onToggle}
      />
    );
    const hideBtn = screen.getByRole('button', { name: 'Hide marked (4)' });
    expect(hideBtn).toHaveAttribute('aria-pressed', 'false');
  });
});
