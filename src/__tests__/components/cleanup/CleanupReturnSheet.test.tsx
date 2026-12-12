import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import commonEN from '@/locales/en/common.json';
import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock({ ...resultsEN, ...commonEN }));

import { CleanupPaceDialog } from '@/components/cleanup/CleanupPaceDialog';
import { CleanupReturnSheet } from '@/components/cleanup/CleanupReturnSheet';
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

describe('CleanupReturnSheet', () => {
  it('does not render a dialog when pendingReturn is null', () => {
    render(
      <CleanupReturnSheet
        pendingReturn={null}
        quota={makeQuota()}
        onAction={vi.fn()}
        onDismiss={vi.fn()}
      />
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders @username with translate="no", all 4 actions, and calls onAction / onDismiss', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const onDismiss = vi.fn();

    render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'build.jason23', source: 'list' }}
        quota={makeQuota()}
        onAction={onAction}
        onDismiss={onDismiss}
      />
    );

    const dialog = screen.getByRole('dialog', {
      name: 'What did you do with @build.jason23?',
    });
    expect(dialog).toBeInTheDocument();

    const handle = screen.getByText('@build.jason23');
    expect(handle).toHaveAttribute('translate', 'no');

    expect(screen.getByText('4 of 40 today · 6 free left')).toBeInTheDocument();
    expect(
      screen.getByText('SafeUnfollow.app never unfollows for you. Your marks stay in this browser.')
    ).toBeInTheDocument();

    const unfollowedBtn = screen.getByRole('button', { name: 'Unfollowed' });
    const keepBtn = screen.getByRole('button', { name: 'Keep' });
    const laterBtn = screen.getByRole('button', { name: 'Later' });
    const goneBtn = screen.getByRole('button', { name: 'Account gone' });

    for (const btn of [unfollowedBtn, keepBtn, laterBtn, goneBtn]) {
      expect(btn).toHaveAttribute('type', 'button');
      expect(btn.className).toMatch(/min-h-(?:11|12)/);
    }

    await user.click(unfollowedBtn);
    expect(onAction).toHaveBeenCalledWith('build.jason23', 'unfollowed', 'list');

    await user.click(keepBtn);
    expect(onAction).toHaveBeenCalledWith('build.jason23', 'kept', 'list');

    await user.click(laterBtn);
    expect(onAction).toHaveBeenCalledWith('build.jason23', 'later', 'list');

    await user.click(goneBtn);
    expect(onAction).toHaveBeenCalledWith('build.jason23', 'gone', 'list');

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('shows the quota-reached caption when a free user is at the daily cap', () => {
    render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'julia_fitness', source: 'list' }}
        quota={makeQuota({
          usedToday: 10,
          freeRemaining: 0,
          isFreeQuotaReached: true,
        })}
        onAction={vi.fn()}
        onDismiss={vi.fn()}
      />
    );

    expect(
      screen.getByText('10 of 10 free unfollows used today. Keep and gone marks still work.')
    ).toBeInTheDocument();
  });

  it('shows the Pro recommended pace caption for Pro users', () => {
    render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'mattcoffee_co', source: 'queue' }}
        quota={makeQuota({
          usedToday: 27,
          isPro: true,
          isFreeQuotaReached: false,
        })}
        onAction={vi.fn()}
        onDismiss={vi.fn()}
      />
    );

    expect(screen.getByText('27 of 40 today · Recommended pace')).toBeInTheDocument();
  });
});

describe('CleanupPaceDialog', () => {
  it('renders recommended pace warning and invokes Stop for today, Continue anyway, and cancel', async () => {
    const user = userEvent.setup();
    const onStopForToday = vi.fn();
    const onContinueAnyway = vi.fn();
    const onCancel = vi.fn();

    render(
      <CleanupPaceDialog
        open={true}
        recommendedPace={40}
        onStopForToday={onStopForToday}
        onContinueAnyway={onContinueAnyway}
        onCancel={onCancel}
      />
    );

    expect(
      screen.getByRole('dialog', { name: 'That is above the recommended pace' })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Past 40 unfollows a day, Instagram may temporarily restrict an account. Pro lets you continue; it is your call.'
      )
    ).toBeInTheDocument();

    const stopBtn = screen.getByRole('button', { name: 'Stop for today' });
    const continueBtn = screen.getByRole('button', { name: 'Continue anyway' });
    expect(stopBtn.className).toMatch(/min-h-(?:11|12)/);
    expect(continueBtn.className).toMatch(/min-h-(?:11|12)/);

    await user.click(stopBtn);
    expect(onStopForToday).toHaveBeenCalledTimes(1);

    await user.click(continueBtn);
    expect(onContinueAnyway).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
