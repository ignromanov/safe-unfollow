import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import commonEN from '@/locales/en/common.json';
import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock({ ...resultsEN, ...commonEN }));

const telemetry = vi.hoisted(() => ({ markedToggle: vi.fn(), queueOpen: vi.fn() }));
vi.mock('@/lib/stats/cleanup-events', () => ({
  cleanupTelemetry: { markedToggle: telemetry.markedToggle, queueOpen: telemetry.queueOpen },
}));

import { CleanupInvite } from '@/components/cleanup/CleanupInvite';
import { MarkFilterChips, MarkedListControls } from '@/components/cleanup/MarkedControls';
import { MemoryRouter } from 'react-router-dom';
import {
  CleanupQueueCard,
  type CleanupQueueCardProps,
} from '@/components/cleanup/CleanupQueueCard';
import { DailyQuotaBar } from '@/components/cleanup/DailyQuotaBar';
import type { CleanupCountsByState } from '@/hooks/useCleanupQueue';
import type { DailyQuotaSnapshot } from '@/lib/cleanup/quota';

function counts(partial: Partial<CleanupCountsByState> = {}): CleanupCountsByState {
  const base = { unfollowed: 0, removed: 0, followed: 0, blocked: 0, kept: 0, gone: 0, ...partial };
  const total =
    partial.total ??
    base.unfollowed + base.removed + base.followed + base.blocked + base.kept + base.gone;
  return { ...base, total };
}

const TOUCH_HEIGHT = /\b(?:min-)?h-(?:11|12)\b/;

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
    countsByState: counts({ unfollowed: 30, kept: 5, gone: 1 }),
    currentCandidate: {
      index: 12,
      username: 'build.jason23',
      followedAtSeconds: 1_615_000_000,
    },
    dateZones: { following: 'utc' },
    quota: makeQuota(),
    isExpanded: true,
    stoppedForToday: false,
    lastMarked: null,
    paceConfirmedToday: false,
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
    onConfirmAbovePace: vi.fn(),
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

  it('renders the compact entry card once, without repeating the free count, and expands', async () => {
    const user = userEvent.setup();
    const props = makeCardProps({ isExpanded: false, queueProcessedCount: 0 });
    render(<CleanupQueueCard {...props} />);

    expect(screen.getByRole('region', { name: 'Cleanup queue' })).toBeInTheDocument();
    expect(screen.getByText('0 of 218')).toBeInTheDocument();
    expect(screen.getAllByText('6 free left')).toHaveLength(1);

    const startBtn = screen.getByRole('button', { name: 'Start one by one' });
    expect(startBtn.className).toMatch(TOUCH_HEIGHT);
    await user.click(startBtn);
    expect(props.onExpand).toHaveBeenCalledTimes(1);
  });

  it('renders the active card: real https link, untranslated handle, answers, quiet answers, disclosure', async () => {
    const user = userEvent.setup();
    const props = makeCardProps();
    render(<CleanupQueueCard {...props} />);

    // Real <a> link to https://instagram.com/... (never instagram://)
    const profileLink = screen.getByRole('link', { name: /Open in Instagram/i });
    expect(profileLink).toHaveAttribute('href', 'https://instagram.com/build.jason23');
    expect(profileLink).toHaveAttribute('target', '_blank');
    expect(profileLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(profileLink.getAttribute('href')).not.toContain('instagram://');
    expect(profileLink).toHaveTextContent('opens in a new tab');
    expect(profileLink.className).toMatch(TOUCH_HEIGHT);

    await user.click(profileLink);
    expect(props.onOpenProfile).toHaveBeenCalledWith('build.jason23');

    const handle = screen.getByText('@build.jason23');
    expect(handle).toHaveAttribute('translate', 'no');
    expect(handle).toHaveAttribute('dir', 'ltr');

    // Relationship as the same chip the list uses, the date as its own line
    expect(screen.getByText('Not following back')).toBeInTheDocument();
    expect(screen.getByText(/^Following since /)).toBeInTheDocument();
    expect(screen.getByText('Account 37 of 218')).toBeInTheDocument();

    const answers = [
      ['Unfollowed', 'unfollowed'],
      ['Keep', 'kept'],
      ['Later', 'later'],
      ['Blocked', 'blocked'],
      ['Account gone', 'gone'],
    ] as const;
    for (const [name, action] of answers) {
      const button = screen.getByRole('button', { name });
      expect(button).toHaveAttribute('type', 'button');
      expect(button.className).toMatch(TOUCH_HEIGHT);
      await user.click(button);
      expect(props.onAction).toHaveBeenLastCalledWith('build.jason23', action);
    }

    expect(
      screen.getByText('SafeUnfollow.app never unfollows for you. Your marks stay in this browser.')
    ).toBeInTheDocument();
  });

  it('moves focus off the answer buttons after a mark, so a double tap cannot mark the next account', async () => {
    const user = userEvent.setup();
    render(<CleanupQueueCard {...makeCardProps()} />);

    const keep = screen.getByRole('button', { name: 'Keep' });
    await user.click(keep);
    expect(keep).not.toHaveFocus();
    expect(document.activeElement).toContainElement(screen.getByText('@build.jason23'));
  });

  it('confirms the last mark in a live region and offers Undo for it', async () => {
    const user = userEvent.setup();
    const props = makeCardProps({ lastMarked: { username: 'emilyski.ig', state: 'unfollowed' } });
    render(<CleanupQueueCard {...props} />);

    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveTextContent('@emilyski.ig');
    expect(status).toHaveTextContent('Unfollowed');
    expect(status.querySelector('[translate="no"]')).toHaveTextContent('@emilyski.ig');

    const undoBtn = screen.getByRole('button', { name: 'Undo @emilyski.ig' });
    expect(undoBtn).toHaveTextContent('Undo');
    await user.click(undoBtn);
    expect(props.onUndo).toHaveBeenCalledWith('emilyski.ig');
  });

  it('shows platform notices before the Instagram link, each dismissible', async () => {
    const user = userEvent.setup();
    const props = makeCardProps({
      notices: {
        showInAppBrowser: true,
        dismissInAppBrowser: vi.fn(),
        showIosStorage: true,
        dismissIosStorage: vi.fn(),
      },
    });
    render(<CleanupQueueCard {...props} />);

    const inApp = screen.getByText(/Instagram app/i);
    const link = screen.getByRole('link', { name: /Open in Instagram/i });
    // DOCUMENT_POSITION_FOLLOWING: the link comes after the notice.
    expect(inApp.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByRole('note')).toHaveLength(2);

    const dismissButtons = screen.getAllByRole('button', { name: 'Dismiss notice' });
    expect(dismissButtons).toHaveLength(2);
    await user.click(dismissButtons[0]!);
    expect(props.notices.dismissInAppBrowser).toHaveBeenCalledTimes(1);
    await user.click(dismissButtons[1]!);
    expect(props.notices.dismissIosStorage).toHaveBeenCalledTimes(1);
  });

  it('leaves out the date line when followedAtSeconds or dateZones.following is absent', () => {
    render(
      <CleanupQueueCard
        {...makeCardProps({
          currentCandidate: { index: 1, username: 'mattcoffee_co', followedAtSeconds: null },
          dateZones: null,
        })}
      />
    );

    expect(screen.getByText('Not following back')).toBeInTheDocument();
    expect(screen.queryByText(/Following since/)).not.toBeInTheDocument();
  });

  it('gates the next profile at the free cap: Continue today or Come back tomorrow, no Instagram link', async () => {
    const user = userEvent.setup();
    const props = makeCardProps({
      quota: makeQuota({ usedToday: 10, freeRemaining: 0, isFreeQuotaReached: true }),
    });
    render(<CleanupQueueCard {...props} />);

    expect(screen.getByText('That is 10 of 10 for today')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Open in Instagram/i })).not.toBeInTheDocument();

    const continueBtn = screen.getByRole('button', { name: 'Continue today' });
    const tomorrowBtn = screen.getByRole('button', { name: 'Come back tomorrow' });
    expect(continueBtn.className).toMatch(TOUCH_HEIGHT);
    expect(tomorrowBtn.className).toMatch(TOUCH_HEIGHT);

    await user.click(continueBtn);
    expect(props.onUpgrade).toHaveBeenCalledTimes(1);
    await user.click(tomorrowBtn);
    expect(props.onStopForToday).toHaveBeenCalledTimes(1);
  });

  it('gates Pro once at the recommended pace, before the next profile, until confirmed', async () => {
    const user = userEvent.setup();
    const proAtPace = makeQuota({ usedToday: 40, isPro: true, isAtOrAbovePace: true });
    const props = makeCardProps({ quota: proAtPace });
    const { rerender } = render(<CleanupQueueCard {...props} />);

    expect(screen.getByText('That is above the recommended pace')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Open in Instagram/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Stop for today' }));
    expect(props.onStopForToday).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Continue anyway' }));
    expect(props.onConfirmAbovePace).toHaveBeenCalledTimes(1);

    rerender(<CleanupQueueCard {...props} paceConfirmedToday={true} />);
    expect(screen.getByRole('link', { name: /Open in Instagram/i })).toBeInTheDocument();
  });

  it('renders the Done for today screen when stoppedForToday is true', async () => {
    const user = userEvent.setup();
    const props = makeCardProps({ stoppedForToday: true, queueProcessedCount: 37 });
    render(<CleanupQueueCard {...props} />);

    expect(screen.getByText('Done for today')).toBeInTheDocument();
    expect(
      screen.getByText('37 marked. The queue continues tomorrow where you stopped.')
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open queue' }));
    expect(props.onResumeToday).toHaveBeenCalledTimes(1);
  });

  it('renders the all-complete screen with every non-zero mark', () => {
    render(
      <CleanupQueueCard
        {...makeCardProps({
          queueTotal: 10,
          queueProcessedCount: 10,
          currentCandidate: null,
          countsByState: counts({ unfollowed: 6, removed: 1, blocked: 1, kept: 2 }),
        })}
      />
    );

    expect(screen.getByText('All 10 accounts reviewed')).toBeInTheDocument();
    expect(screen.getByText('6 unfollowed · 1 removed · 1 blocked · 2 kept')).toBeInTheDocument();
  });

  it('renders DailyQuotaBar for free, Pro, and young accounts', () => {
    const { rerender, container } = render(<DailyQuotaBar quota={makeQuota()} />);
    expect(screen.getByText('4 of 40 today')).toBeInTheDocument();
    expect(screen.getByText('6 free left')).toBeInTheDocument();
    expect(screen.getByText('30 more unlock with Pro')).toBeInTheDocument();
    expect(
      screen.getByText(
        '40 is the recommended daily pace, not an Instagram limit. Unfollows, follows, removals and blocks count; Keep and Gone don\u2019t.'
      )
    ).toBeInTheDocument();

    // The inline variant inside the active queue keeps the numbers and drops the explanation
    rerender(<DailyQuotaBar quota={makeQuota()} variant="inline" />);
    expect(screen.getByText('4 of 40 today')).toBeInTheDocument();
    expect(screen.queryByText(/recommended daily pace/)).not.toBeInTheDocument();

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
    expect(screen.getByRole('note')).toHaveTextContent(
      /earliest follow in this file is under 6 months old/i
    );

    rerender(<DailyQuotaBar quota={makeQuota({ usedToday: 27, isPro: true })} />);
    expect(screen.getByText('27 today')).toBeInTheDocument();
    expect(screen.queryByText(/of 40/)).not.toBeInTheDocument();
    expect(screen.getByText('Recommended pace: 40 a day')).toBeInTheDocument();
    expect(screen.queryByText('No daily cap with Pro')).not.toBeInTheDocument();
    expect(screen.queryByText(/unlock with Pro/i)).not.toBeInTheDocument();
    expect(container.querySelector('[data-over-pace]')).toBeNull();

    rerender(<DailyQuotaBar quota={makeQuota({ usedToday: 470, isPro: true })} />);
    expect(screen.getByText('470 today')).toBeInTheDocument();
    expect(screen.queryByText(/of 40/)).not.toBeInTheDocument();
    expect(container.querySelector('[data-over-pace]')).not.toBeNull();
  });

  it('labels the position as an account in the queue, not a count', () => {
    render(<CleanupQueueCard {...makeCardProps({ queueTotal: 900, queueProcessedCount: 898 })} />);
    expect(screen.getByText('Account 899 of 900')).toBeInTheDocument();
  });

  it('puts the marked toggle in the list card header: one stable label, pressed when shown, count flashing', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();

    const { container, rerender } = render(
      <MarkedListControls
        countsByState={counts()}
        hideProcessed={true}
        onToggleHideProcessed={onToggle}
      />
    );
    expect(container.firstChild).toBeNull();

    const four = counts({ unfollowed: 2, kept: 1, gone: 1 });
    rerender(
      <MarkedListControls
        countsByState={four}
        hideProcessed={true}
        onToggleHideProcessed={onToggle}
      />
    );
    const toggle = screen.getByRole('button', { name: '4 marked — show them in the list' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(toggle).toHaveTextContent('4 marked');
    const count = screen.getByText('4 marked');
    expect(count).toHaveAttribute('data-flash');
    expect(count.className).toContain('motion-safe:animate-[su-flash');

    await user.click(toggle);
    expect(onToggle).toHaveBeenLastCalledWith(false);
    expect(telemetry.markedToggle).toHaveBeenLastCalledWith('header', 'all', true);

    // Shown, and a new mark: same name, pressed, and the count remounts to replay the flash.
    rerender(
      <MarkedListControls
        countsByState={counts({ unfollowed: 3, kept: 1, gone: 1 })}
        hideProcessed={false}
        onToggleHideProcessed={onToggle}
      />
    );
    const pressed = screen.getByRole('button', { name: '5 marked — show them in the list' });
    expect(pressed).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('5 marked')).not.toBe(count);
    await user.click(pressed);
    expect(onToggle).toHaveBeenLastCalledWith(true);
    expect(telemetry.markedToggle).toHaveBeenLastCalledWith('header', 'all', false);

    // Paused questions are not switched back on here: that is the queue card's line.
    expect(screen.queryByRole('button', { name: /paused/i })).not.toBeInTheDocument();
  });

  it('switches the list questions off until tomorrow and back on from the queue card', async () => {
    const user = userEvent.setup();
    const onPause = vi.fn();
    const onResume = vi.fn();
    const props = {
      queueTotal: 218,
      queueProcessedCount: 37,
      allReviewed: false,
      quota: makeQuota(),
      onPauseAsk: onPause,
      onResumeAsk: onResume,
    };
    const { rerender } = render(
      <MemoryRouter>
        <CleanupInvite {...props} askPaused="none" />
      </MemoryRouter>
    );
    const toggle = screen.getByRole('switch', {
      name: 'Ask what I did after opening a profile from the list',
    });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByText('Off until tomorrow')).not.toBeInTheDocument();
    await user.click(toggle);
    expect(onPause).toHaveBeenCalledTimes(1);

    rerender(
      <MemoryRouter>
        <CleanupInvite {...props} askPaused="today" />
      </MemoryRouter>
    );
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('Off until tomorrow')).toBeInTheDocument();
    await user.click(screen.getByRole('switch'));
    expect(onResume).toHaveBeenCalledTimes(1);
  });

  it('reports which invitation card opened the queue', async () => {
    const user = userEvent.setup();
    telemetry.queueOpen.mockClear();
    render(
      <MemoryRouter>
        <CleanupInvite
          surface="list_end"
          queueTotal={218}
          queueProcessedCount={0}
          allReviewed={false}
          quota={makeQuota()}
        />
      </MemoryRouter>
    );
    expect(telemetry.queueOpen).not.toHaveBeenCalled();

    await user.click(screen.getByRole('link', { name: 'Open the queue' }));

    expect(telemetry.queueOpen).toHaveBeenCalledTimes(1);
    expect(telemetry.queueOpen).toHaveBeenCalledWith('list_end');
  });

  it("invites to the queue page with progress and today's limit, or says everything is reviewed", () => {
    const { rerender } = render(
      <MemoryRouter>
        <CleanupInvite
          queueTotal={218}
          queueProcessedCount={37}
          allReviewed={false}
          quota={makeQuota()}
        />
      </MemoryRouter>
    );
    expect(screen.getByRole('region', { name: 'Cleanup queue' })).toBeInTheDocument();
    expect(screen.getByText('37 of 218 reviewed')).toBeInTheDocument();
    expect(screen.getByText('4 of 40 today')).toBeInTheDocument();
    expect(screen.getByText('6 free left')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue the queue' })).toHaveAttribute(
      'href',
      '/cleanup'
    );

    rerender(
      <MemoryRouter>
        <CleanupInvite
          queueTotal={218}
          queueProcessedCount={0}
          allReviewed={false}
          quota={makeQuota({ isPro: true })}
        />
      </MemoryRouter>
    );
    expect(screen.getByRole('link', { name: 'Open the queue' })).toBeInTheDocument();
    expect(screen.queryByText('No daily cap with Pro')).not.toBeInTheDocument();
    expect(screen.getByText('Recommended pace: 40 a day')).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <CleanupInvite
          queueTotal={218}
          queueProcessedCount={218}
          allReviewed={true}
          quota={makeQuota()}
        />
      </MemoryRouter>
    );
    expect(screen.getByText('All 218 accounts reviewed')).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <CleanupInvite
          queueTotal={0}
          queueProcessedCount={0}
          allReviewed={false}
          quota={makeQuota()}
        />
      </MemoryRouter>
    );
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('drops the card heading on the queue page, where the page heading names it', () => {
    render(<CleanupQueueCard {...makeCardProps({ hideHeading: true, onCollapse: undefined })} />);
    expect(screen.queryByText('Cleanup queue')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Collapse/ })).not.toBeInTheDocument();
    expect(screen.getByText('Account 37 of 218')).toBeInTheDocument();
  });

  it('lists one filter chip per mark that has rows, pressed when shown, and reports the filters press', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(
      <MarkFilterChips
        countsByState={counts({ unfollowed: 11, kept: 3 })}
        shownMarkStates={new Set(['kept'] as const)}
        onToggleMarkState={onToggle}
      />
    );

    expect(screen.getByRole('heading', { name: 'Your marks' })).toBeInTheDocument();
    const chips = screen.getAllByRole('button');
    expect(chips.map(chip => chip.dataset.markFilter)).toEqual(['unfollowed', 'kept']);

    const unfollowed = screen.getByRole('button', { name: /Unfollowed/ });
    expect(unfollowed).toHaveAttribute('aria-pressed', 'false');
    expect(unfollowed).toHaveTextContent('11');
    expect(screen.getByRole('button', { name: /Keep/ })).toHaveAttribute('aria-pressed', 'true');

    await user.click(unfollowed);
    expect(onToggle).toHaveBeenCalledWith('unfollowed');
    expect(telemetry.markedToggle).toHaveBeenLastCalledWith('filters', 'unfollowed', true);
  });
});
