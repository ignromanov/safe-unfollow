import { AccountItem, type AccountItemProps } from '@/components/AccountItem';
import { estimateRowHeight } from '@/components/account-row-geometry';
import type { BadgeKey, BadgeMap, DateZones } from '@/core/types';
import { createFollowDateFormatter } from '@/lib/follow-dates';
import resultsEN from '@/locales/en/results.json';
import { fireEvent, render, screen } from '@testing-library/react';

// 'UTC' keeps the assertions independent of the CI machine's TZ.
const fmt = createFollowDateFormatter('en', 'UTC');
const Z: DateZones = { following: 'local', followers: 'local' };

const row = (badges: BadgeMap, over: Partial<AccountItemProps> = {}) =>
  render(
    <AccountItem
      account={{ username: 'a', badges }}
      index={0}
      totalCount={1}
      dateZones={Z}
      formatDate={fmt}
      reserveDateLine
      {...over}
    />
  );

describe('AccountItem date line', () => {
  it('shows the following line with the day only', () => {
    row({ following: 1727654400 });
    expect(screen.getByText('Following since Sep 30, 2024')).toBeInTheDocument();
  });

  it('promise 1: no time of day', () => {
    const { container } = row({ following: 1727654400 + 18 * 3600 + 32 * 60 });
    expect(container.textContent).not.toMatch(/\d{1,2}:\d{2}/);
  });

  it('promise 2: no date for a badge the row does not carry', () => {
    const { container } = row({ followers: true }, { dateZones: { following: 'local' } });
    expect(container.textContent).not.toMatch(/since|\d{4}/);
  });

  it('promise 3: no unfollowed, restricted, close or dismissed line', () => {
    const { container } = row(
      { unfollowed: 1, restricted: 2, close: 3, dismissed: 4 },
      {
        dateZones: {
          unfollowed: 'utc',
          restricted: 'utc',
          close: 'utc',
          dismissed: 'utc',
          following: 'utc',
        },
      }
    );
    expect(container.textContent).not.toMatch(/since|sent|\d{4}/);
  });

  it('promise 3: excluded badges neither get a line nor displace the following line', () => {
    const { container } = row(
      {
        following: 1727654400,
        unfollowed: 1700000000,
        restricted: 1710000000,
        close: 1720000000,
        dismissed: 1730000000,
      },
      {
        dateZones: {
          following: 'utc',
          unfollowed: 'utc',
          restricted: 'utc',
          close: 'utc',
          dismissed: 'utc',
        },
      }
    );
    expect(container.querySelector('p')?.textContent).toBe('Following since Sep 30, 2024');
  });

  it('promise 4: an undated row keeps an empty box; a pre-PR-2 row has no box and no digits', () => {
    const undated = row({ following: true });
    expect(undated.container.querySelector('p')?.textContent).toBe('');
    undated.unmount();
    const old = row({ following: 1727654400 }, { dateZones: null, reserveDateLine: false });
    expect(old.container.querySelector('p')).toBeNull();
    expect(old.container.textContent).not.toMatch(/\d{4}/);
  });

  it('the click payload carries badge keys only, never a date', () => {
    const onAccountClick = vi.fn();
    row({ following: 1727654400, followers: true }, { onAccountClick });
    expect(screen.getByRole('article')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link'));
    expect(onAccountClick).toHaveBeenCalledWith(['following', 'followers']);
  });
});

// A page translator rewrites every text node it is allowed to read, and a hosted one may send that
// text off the device to do it. A username is a proper noun in nobody's language, so translating it
// can only corrupt it, and it is the one piece of the reader's export this page shows.
describe('AccountItem under a page translator', () => {
  it('marks the username as not for translation', () => {
    render(
      <AccountItem
        account={{ username: 'some.friend', badges: {} }}
        index={0}
        totalCount={1}
        dateZones={null}
        formatDate={fmt}
        reserveDateLine={false}
      />
    );
    expect(screen.getByText('@some.friend')).toHaveAttribute('translate', 'no');
  });
});

describe('AccountItem cleanup queue integration', () => {
  it('calls both onAccountClick and onProfileOpen when clicking the profile link', () => {
    const onAccountClick = vi.fn();
    const onProfileOpen = vi.fn();
    row({ notFollowingBack: true }, { onAccountClick, onProfileOpen });

    fireEvent.click(screen.getByRole('link'));

    expect(onAccountClick).toHaveBeenCalledWith(['notFollowingBack']);
    // The badges travel with the username: they decide which answers the return sheet offers.
    expect(onProfileOpen).toHaveBeenCalledWith('a', { notFollowingBack: true }, undefined);
  });

  it('calls onProfileOpen even when onAccountClick is omitted', () => {
    const onProfileOpen = vi.fn();
    row({ notFollowingBack: true }, { onProfileOpen });

    fireEvent.click(screen.getByRole('link'));

    expect(onProfileOpen).toHaveBeenCalledWith('a', { notFollowingBack: true }, undefined);
  });

  it('puts the mark chip first in the badge row and a sibling icon Undo outside the anchor, on one line', () => {
    const onUndoMark = vi.fn();
    const { container } = row(
      { notFollowingBack: true },
      {
        account: { username: 'marked.user', badges: { notFollowingBack: true } },
        markState: 'unfollowed',
        onUndoMark,
        dateZones: null,
        reserveDateLine: false,
      }
    );

    const article = screen.getByRole('article');
    expect(article).toHaveClass('flex', 'items-center');
    expect(article).not.toHaveClass('flex-col');

    const link = screen.getByRole('link');
    const chip = container.querySelector('[data-mark="unfollowed"]');
    expect(chip).toHaveTextContent('Unfollowed');
    expect(link).toContainElement(chip as HTMLElement);
    // First chip of the badge row, before the relationship badges.
    expect(chip?.parentElement?.firstElementChild).toBe(chip);

    const undoBtn = screen.getByRole('button', { name: 'Undo @marked.user' });
    expect(undoBtn).toHaveTextContent('');
    expect(undoBtn).toHaveAttribute('type', 'button');
    expect(undoBtn.className).toMatch(/\bsize-11\b/);
    expect(undoBtn.closest('a')).toBeNull();
    expect(container.querySelector('p')).toBeNull();

    fireEvent.click(undoBtn);
    expect(onUndoMark).toHaveBeenCalledWith('marked.user');
  });

  it('dims a row that was just marked into a hidden state', () => {
    row(
      { notFollowingBack: true },
      {
        account: { username: 'fading.user', badges: { notFollowingBack: true } },
        markState: 'kept',
        fading: true,
      }
    );
    const article = screen.getByRole('article');
    expect(article).toHaveAttribute('data-fading', 'true');
    expect(article).toHaveClass('opacity-40');
  });

  it('keeps unmarked rows on their original block geometry without flex-col stacking', () => {
    row({ notFollowingBack: true });

    const article = screen.getByRole('article');
    expect(article).not.toHaveClass('flex-col');
    expect(article).not.toHaveClass('sm:flex-row');
  });

  it('renders localized status labels for kept and gone states', () => {
    const keptView = row(
      { notFollowingBack: true },
      {
        account: { username: 'kept.user', badges: { notFollowingBack: true } },
        markState: 'kept',
      }
    );
    expect(screen.getByText('Keep')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    keptView.unmount();

    row(
      { notFollowingBack: true },
      {
        account: { username: 'gone.user', badges: { notFollowingBack: true } },
        markState: 'gone',
      }
    );
    expect(screen.getByText('Account gone')).toBeInTheDocument();
  });

  it('renders the Instagram-action marks a reader can record from the list', () => {
    for (const [state, label] of [
      ['removed', 'Removed follower'],
      ['followed', 'Followed'],
      ['blocked', 'Blocked'],
    ] as const) {
      const view = row(
        { followers: true },
        { account: { username: `${state}.user`, badges: { followers: true } }, markState: state }
      );
      expect(screen.getByText(label)).toBeInTheDocument();
      view.unmount();
    }
  });
});

describe('AccountItem in an open list', () => {
  const badges: BadgeMap = { following: 1727654400, notFollowingBack: true };
  const name = (badge: keyof typeof resultsEN.badges) => resultsEN.badges[badge];

  const mutual: BadgeMap = { following: 1727654400, followers: 1727654400, mutuals: true };
  const drawn = (container: HTMLElement) =>
    [...container.querySelectorAll('[data-slot="row-badges"] > span')].map(el => el.textContent);

  it.each<[BadgeKey, BadgeMap]>([
    ['notFollowingBack', badges],
    ['notFollowedBack', { followers: 1727654400, notFollowedBack: true }],
    ['mutuals', mutual],
  ])('hides what the open list %s implies, and keeps any other badge', (openList, implied) => {
    const { container, unmount } = row(implied, { openList });
    expect(drawn(container)).toEqual([]);
    // The date is not a repeat: it stays.
    expect(container).toHaveTextContent(/since/);
    unmount();

    const other = row({ ...implied, close: 1 }, { openList });
    expect(drawn(other.container)).toEqual([name('close')]);
  });

  it('hides only its own badge in a list that implies nothing', () => {
    const { container } = row(mutual, { openList: 'followers' });

    expect(drawn(container)).toEqual([name('following'), name('mutuals')]);
  });

  it.each(['all', null] as const)('draws every badge when the open list is %s', openList => {
    const { container } = row(mutual, { openList });

    expect(drawn(container)).toEqual([name('following'), name('followers'), name('mutuals')]);
  });

  it('leaves out the badge line, not an empty one, when nothing else is known', () => {
    const { container } = row({ unfollowed: 1700000000 }, { openList: 'unfollowed' });

    expect(screen.queryByText(name('unfollowed'))).toBeNull();
    expect(container.querySelector('[data-slot="row-badges"]')).toBeNull();
  });

  it('keeps the line for a mark', () => {
    const { container } = row(
      { unfollowed: 1700000000 },
      { openList: 'unfollowed', markState: 'kept' }
    );

    expect(container.querySelector('[data-slot="row-badges"] [data-mark="kept"]')).not.toBeNull();
  });

  it('still reports every badge of the account on a press', () => {
    const onAccountClick = vi.fn();
    const onProfileOpen = vi.fn();
    row(badges, { openList: 'notFollowingBack', onAccountClick, onProfileOpen });

    fireEvent.click(screen.getByRole('link'));

    expect(onAccountClick).toHaveBeenCalledWith(['following', 'notFollowingBack']);
    expect(onProfileOpen.mock.calls[0]![1]).toBe(badges);
  });

  // jsdom computes no layout, so the declared minimum is compared with the estimate. A row
  // without the badge line is as high as its neighbours only because of this minimum.
  it.each([true, false])('is as high as estimated without badges, dates reserved: %s', dated => {
    const { container } = row(
      { unfollowed: 1 },
      { openList: 'unfollowed', reserveDateLine: dated }
    );
    const box = container.querySelector('[data-slot="row-body"]')!;
    const link = screen.getByRole('link');
    const px = (el: Element, pattern: RegExp) => {
      const match = [...el.classList].map(c => pattern.exec(c)).find(Boolean);
      if (!match) throw new Error(`no ${pattern} on ${el.className}`);
      return Number(match[1]);
    };

    const mobile = px(box, /^min-h-\[(\d+)px\]$/) + 2 * 4 * px(link, /^py-(\d+)$/);
    const desktop = px(box, /^md:min-h-\[(\d+)px\]$/) + 2 * 4 * px(link, /^md:py-(\d+)$/);
    expect(mobile).toBe(estimateRowHeight({ reserveDateLine: dated, desktop: false }));
    expect(desktop).toBe(estimateRowHeight({ reserveDateLine: dated, desktop: true }));
  });
});
