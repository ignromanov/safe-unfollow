import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import commonEN from '@/locales/en/common.json';
import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock({ ...resultsEN, ...commonEN }));

import { CleanupReturnSheet } from '@/components/cleanup/CleanupReturnSheet';
import { MARK_STYLES } from '@/constants/mark-styles';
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

const YOU_FOLLOW: CleanupRelation = { following: true, followers: false, pending: false };
const MUTUAL: CleanupRelation = { following: true, followers: true, pending: false };
const FOLLOWS_YOU: CleanupRelation = { following: false, followers: true, pending: false };

const TOUCH_HEIGHT = /\b(?:min-)?h-(?:11|12)\b/;

describe('CleanupReturnSheet', () => {
  it('lets every answer wrap a long label, "Nothing changed" and the locked upgrade included', () => {
    render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'build.jason23', source: 'list', relation: YOU_FOLLOW }}
        quota={makeQuota({ isFreeQuotaReached: true, freeRemaining: 0, usedToday: 10 })}
        currentMark="kept"
        onAction={vi.fn()}
        onDismiss={vi.fn()}
        onUpgrade={vi.fn()}
        onPause={vi.fn()}
        onRemoveMark={vi.fn()}
      />
    );
    const answers = Array.from(document.querySelectorAll<HTMLElement>('[data-answer]'));
    expect(answers.map(button => button.dataset.answer)).toContain('unchanged');
    for (const button of [...answers, screen.getByRole('button', { name: /Continue today/ })]) {
      expect(button.className, button.dataset.answer).toContain('whitespace-normal');
      expect(button.className, button.dataset.answer).not.toContain('whitespace-nowrap');
    }
  });

  it('lets a marked account lose its mark, and offers nothing of the sort for an unmarked one', async () => {
    const user = userEvent.setup();
    const onRemoveMark = vi.fn();
    const props = {
      pendingReturn: { username: 'build.jason23', source: 'list' as const, relation: YOU_FOLLOW },
      quota: makeQuota(),
      onAction: vi.fn(),
      onDismiss: vi.fn(),
      onUpgrade: vi.fn(),
      onPause: vi.fn(),
      onRemoveMark,
    };
    const { rerender } = render(<CleanupReturnSheet {...props} currentMark="kept" />);
    await user.click(screen.getByRole('button', { name: 'Remove mark' }));
    expect(onRemoveMark).toHaveBeenCalledWith('build.jason23');

    rerender(<CleanupReturnSheet {...props} currentMark={null} />);
    expect(screen.queryByRole('button', { name: 'Remove mark' })).not.toBeInTheDocument();
  });

  it('shows a Pro reader no limit, lock or upgrade, and no "of pace" total', () => {
    render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'build.jason23', source: 'list', relation: YOU_FOLLOW }}
        quota={makeQuota({ isPro: true, usedToday: 470, isFreeQuotaReached: true })}
        onAction={vi.fn()}
        onDismiss={vi.fn()}
        onUpgrade={vi.fn()}
        onPause={vi.fn()}
      />
    );
    expect(screen.getByText('470 today · Recommended pace: 40 a day')).toBeInTheDocument();
    expect(screen.queryByText('Continue today')).not.toBeInTheDocument();
    expect(screen.queryByText(/with Pro/)).not.toBeInTheDocument();
  });

  it('says the answer was not saved, in a live region, and keeps the question open', () => {
    render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'build.jason23', source: 'list', relation: YOU_FOLLOW }}
        quota={makeQuota()}
        saveFailed
        onAction={vi.fn()}
        onDismiss={vi.fn()}
        onUpgrade={vi.fn()}
        onPause={vi.fn()}
      />
    );

    const message = screen.getByText(resultsEN.cleanup.saveFailed);
    expect(message.closest('[role="status"]')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('does not render a dialog when pendingReturn is null', () => {
    render(
      <CleanupReturnSheet
        pendingReturn={null}
        quota={makeQuota()}
        onAction={vi.fn()}
        onDismiss={vi.fn()}
        onUpgrade={vi.fn()}
        onPause={vi.fn()}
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
        onUpgrade={vi.fn()}
        onPause={vi.fn()}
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
        onUpgrade={vi.fn()}
        onPause={vi.fn()}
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
        onUpgrade={vi.fn()}
        onPause={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: 'Unfollowed' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Removed follower' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Followed' })).not.toBeInTheDocument();
  });

  it('offers Removed follower and Followed for someone who follows you, with the limit caption', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'julia_fitness', source: 'list', relation: FOLLOWS_YOU }}
        quota={makeQuota()}
        onAction={onAction}
        onDismiss={vi.fn()}
        onUpgrade={vi.fn()}
        onPause={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: 'Unfollowed' })).not.toBeInTheDocument();
    // Removing and following spend the same daily limit as unfollowing.
    expect(screen.getByText('4 of 40 today · 6 free left')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Removed follower' }));
    expect(onAction).toHaveBeenLastCalledWith('julia_fitness', 'removed', 'list');
    await user.click(screen.getByRole('button', { name: 'Followed' }));
    expect(onAction).toHaveBeenLastCalledWith('julia_fitness', 'followed', 'list');
  });

  it('locks the Instagram actions behind Pro at the free limit; Keep, Later and Gone still answer', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const onUpgrade = vi.fn();
    render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'julia_fitness', source: 'list', relation: MUTUAL }}
        quota={makeQuota({ usedToday: 10, freeRemaining: 0, isFreeQuotaReached: true })}
        onAction={onAction}
        onDismiss={vi.fn()}
        onUpgrade={onUpgrade}
        onPause={vi.fn()}
      />
    );

    expect(
      screen.getByText(
        '10 of 10 free actions today. Unfollow, remove, follow, block and cancel request unlock with Pro; Keep and Later still work.'
      )
    ).toBeInTheDocument();

    for (const name of ['Unfollowed', 'Removed follower', 'Blocked']) {
      const locked = screen.getByRole('button', { name: `${name} — unlocks with Pro` });
      expect(locked).toHaveAttribute('data-locked', 'true');
      expect(locked.className).toContain('pro-outline');
      expect(locked.className).toContain('pro-run-twice');
      await user.click(locked);
    }
    expect(onUpgrade).toHaveBeenCalledTimes(3);
    expect(onAction).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Continue today' }));
    expect(onUpgrade).toHaveBeenCalledTimes(4);

    await user.click(screen.getByRole('button', { name: 'Keep' }));
    expect(onAction).toHaveBeenLastCalledWith('julia_fitness', 'kept', 'list');
    await user.click(screen.getByRole('button', { name: 'Account gone' }));
    expect(onAction).toHaveBeenLastCalledWith('julia_fitness', 'gone', 'list');
  });

  it('colours each mark answer like the chip it leaves; Later sets no mark and stays neutral', () => {
    render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'emilyski.ig', source: 'list', relation: MUTUAL }}
        quota={makeQuota()}
        onAction={vi.fn()}
        onDismiss={vi.fn()}
        onUpgrade={vi.fn()}
        onPause={vi.fn()}
      />
    );

    for (const [name, state] of [
      ['Unfollowed', 'unfollowed'],
      ['Removed follower', 'removed'],
      ['Keep', 'kept'],
      ['Blocked', 'blocked'],
      ['Account gone', 'gone'],
    ] as const) {
      const button = screen.getByRole('button', { name });
      expect(button.className).toContain(MARK_STYLES[state].button.split(' ')[0]);
      expect(button.querySelector('svg')?.getAttribute('class')).toContain(
        MARK_STYLES[state].icon.split(' ')[0]
      );
    }
    expect(screen.getByRole('button', { name: 'Later' }).className).toContain('bg-card');
  });

  it('offers one quiet way to stop asking after list profiles, until tomorrow only', async () => {
    const user = userEvent.setup();
    const onPause = vi.fn();
    const { rerender } = render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'emilyski.ig', source: 'list', relation: YOU_FOLLOW }}
        quota={makeQuota()}
        onAction={vi.fn()}
        onDismiss={vi.fn()}
        onUpgrade={vi.fn()}
        onPause={onPause}
      />
    );

    expect(screen.queryByText(/until i turn it back on/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Don’t ask again today' }));
    expect(onPause).toHaveBeenCalledTimes(1);

    // The queue always asks.
    rerender(
      <CleanupReturnSheet
        pendingReturn={{ username: 'emilyski.ig', source: 'queue', relation: YOU_FOLLOW }}
        quota={makeQuota()}
        onAction={vi.fn()}
        onDismiss={vi.fn()}
        onUpgrade={vi.fn()}
        onPause={onPause}
      />
    );
    expect(screen.queryByRole('button', { name: 'Don’t ask again today' })).not.toBeInTheDocument();
  });

  it('asks "anything new" about an account that already carries a mark', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const onDismiss = vi.fn();
    render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'emilyski.ig', source: 'list', relation: MUTUAL }}
        currentMark="unfollowed"
        quota={makeQuota()}
        onAction={onAction}
        onDismiss={onDismiss}
        onUpgrade={vi.fn()}
        onPause={vi.fn()}
      />
    );

    expect(screen.getByRole('dialog')).toHaveAccessibleName('Anything new with @emilyski.ig?');
    expect(
      screen.getByText('Marked now:').querySelector('[data-mark="unfollowed"]')
    ).not.toBeNull();
    // The current answer is not offered again; Later gives way to Nothing changed.
    expect(screen.queryByRole('button', { name: 'Unfollowed' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Later' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Keep' }));
    expect(onAction).toHaveBeenLastCalledWith('emilyski.ig', 'kept', 'list');
    await user.click(screen.getByRole('button', { name: 'Nothing changed' }));
    expect(onDismiss).toHaveBeenCalled();
  });

  it('shows the Pro caption for Pro users', () => {
    render(
      <CleanupReturnSheet
        pendingReturn={{ username: 'mattcoffee_co', source: 'queue', relation: YOU_FOLLOW }}
        quota={makeQuota({ usedToday: 27, isPro: true })}
        onAction={vi.fn()}
        onDismiss={vi.fn()}
        onUpgrade={vi.fn()}
        onPause={vi.fn()}
      />
    );

    expect(screen.getByText('27 today · Recommended pace: 40 a day')).toBeInTheDocument();
  });
});
