import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import commonEN from '@/locales/en/common.json';
import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock({ ...resultsEN, ...commonEN }));

import { CleanupReturnSheet } from '@/components/cleanup/CleanupReturnSheet';
import type { CleanupRelation } from '@/lib/cleanup/actions';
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

const YOU_FOLLOW: CleanupRelation = { following: true, followers: false };
const MUTUAL: CleanupRelation = { following: true, followers: true };
const FOLLOWS_YOU: CleanupRelation = { following: false, followers: true };

const TOUCH_HEIGHT = /\b(?:min-)?h-(?:11|12)\b/;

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

  it('asks about an account you follow: handle not translated, Unfollowed leads, every answer is reported', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const onDismiss = vi.fn();

    render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'build.jason23', source: 'list', relation: YOU_FOLLOW }}
        quota={makeQuota()}
        onAction={onAction}
        onDismiss={onDismiss}
      />
    );

    expect(
      screen.getByRole('dialog', { name: 'What did you do with @build.jason23?' })
    ).toBeInTheDocument();
    const handle = screen.getByText('@build.jason23');
    expect(handle).toHaveAttribute('translate', 'no');
    expect(handle).toHaveAttribute('dir', 'ltr');

    expect(screen.getByText('4 of 40 today · 6 free left')).toBeInTheDocument();
    expect(
      screen.getByText('SafeUnfollow.app never unfollows for you. Your marks stay in this browser.')
    ).toBeInTheDocument();

    // Only what Instagram lets you do with someone you follow and who does not follow you.
    expect(screen.queryByRole('button', { name: 'Removed follower' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Followed' })).not.toBeInTheDocument();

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
      expect(onAction).toHaveBeenLastCalledWith('build.jason23', action, 'list');
    }

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('opens with focus on the sheet, not on an answer', () => {
    render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'build.jason23', source: 'queue', relation: YOU_FOLLOW }}
        quota={makeQuota()}
        onAction={vi.fn()}
        onDismiss={vi.fn()}
      />
    );

    expect(screen.getByRole('dialog')).toHaveFocus();
  });

  it('offers Unfollowed and Removed follower side by side for a mutual', () => {
    render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'emilyski.ig', source: 'list', relation: MUTUAL }}
        quota={makeQuota()}
        onAction={vi.fn()}
        onDismiss={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: 'Unfollowed' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Removed follower' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Followed' })).not.toBeInTheDocument();
  });

  it('offers Removed follower and Followed for someone who follows you, without the pace caption', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'julia_fitness', source: 'list', relation: FOLLOWS_YOU }}
        quota={makeQuota()}
        onAction={onAction}
        onDismiss={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: 'Unfollowed' })).not.toBeInTheDocument();
    expect(screen.queryByText('4 of 40 today · 6 free left')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Removed follower' }));
    expect(onAction).toHaveBeenLastCalledWith('julia_fitness', 'removed', 'list');
    await user.click(screen.getByRole('button', { name: 'Followed' }));
    expect(onAction).toHaveBeenLastCalledWith('julia_fitness', 'followed', 'list');
  });

  it('still records Unfollowed when a free reader is at the daily cap', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'julia_fitness', source: 'list', relation: YOU_FOLLOW }}
        quota={makeQuota({ usedToday: 10, freeRemaining: 0, isFreeQuotaReached: true })}
        onAction={onAction}
        onDismiss={vi.fn()}
      />
    );

    expect(
      screen.getByText(
        '10 of 10 free unfollows today. Your marks still save; the queue continues tomorrow or with Pro.'
      )
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Unfollowed' }));
    expect(onAction).toHaveBeenCalledWith('julia_fitness', 'unfollowed', 'list');
  });

  it('shows the Pro caption for Pro users', () => {
    render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'mattcoffee_co', source: 'queue', relation: YOU_FOLLOW }}
        quota={makeQuota({ usedToday: 27, isPro: true })}
        onAction={vi.fn()}
        onDismiss={vi.fn()}
      />
    );

    expect(screen.getByText('27 of 40 today · No daily cap with Pro')).toBeInTheDocument();
  });
});
