import { AccountItem, type AccountItemProps } from '@/components/AccountItem';
import { LIST_CARD } from '@/components/results/layout-class';
import { LIST_VISUALS } from '@/components/results/list-visuals';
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
      {...over}
    />
  );

describe('AccountItem avatar', () => {
  it('draws the character of the username in the row', () => {
    const { container } = row({ following: true });
    expect(container.querySelectorAll('[data-slot="username-avatar"]')).toHaveLength(1);
  });
});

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
    expect(container.querySelector('p')).toHaveTextContent(/^Following since Sep 30, 2024$/);
  });

  it('promise 4: an undated row has no date line and a pre-PR-2 file has no digits', () => {
    const undated = row({ following: true });
    expect(undated.container.querySelector('p')).toBeNull();
    undated.unmount();
    const old = row({ following: 1727654400 }, { dateZones: null });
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

  it('puts the mark chip first among the labels and a sibling icon Undo outside the anchor, on one line', () => {
    const onUndoMark = vi.fn();
    const { container } = row(
      { notFollowingBack: true },
      {
        account: { username: 'marked.user', badges: { notFollowingBack: true } },
        markState: 'unfollowed',
        onUndoMark,
        dateZones: null,
      }
    );

    const article = screen.getByRole('article');
    expect(article).toHaveClass('flex', 'items-center');
    expect(article).not.toHaveClass('flex-col');

    const link = screen.getByRole('link');
    const chip = container.querySelector('[data-mark="unfollowed"]');
    expect(chip).toHaveTextContent('Unfollowed');
    expect(link).toContainElement(chip as HTMLElement);
    // First among the labels.
    expect(chip?.parentElement?.firstElementChild).toBe(chip);

    const undoBtn = screen.getByRole('button', { name: 'Undo @marked.user' });
    expect(undoBtn).toHaveTextContent('');
    expect(undoBtn).toHaveAttribute('type', 'button');
    expect(undoBtn.className).toMatch(/\bsize-11\b/);
    expect(undoBtn.closest('a')).toBeNull();
    // No zones, so the second line says the relation and no date.
    expect(container.querySelector('p')).toHaveTextContent(resultsEN.badges.notFollowingBack);
    expect(container.querySelector('p')).not.toHaveTextContent(/\d/);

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

describe('AccountItem two lines', () => {
  const name = (badge: BadgeKey) => resultsEN.badges[badge];
  const mutual: BadgeMap = { following: 1727654400, followers: 1727654400, mutuals: true };
  const notBack: BadgeMap = { following: 1727654400, notFollowingBack: true };

  const labels = (container: HTMLElement) =>
    [...container.querySelectorAll('[data-slot="row-labels"] > span')].map(el => el.textContent);
  const icon = (container: HTMLElement) => container.querySelector('[data-slot="row-relation"]');
  const secondLine = (container: HTMLElement) => container.querySelector('p');

  it('draws the relation icon beside the date in "all", with its name for screen readers', () => {
    const { container } = row(notBack, { openList: 'all' });

    expect(icon(container)).toHaveAttribute('aria-hidden', 'true');
    for (const cls of LIST_VISUALS.notFollowingBack.colorClass.split(' ')) {
      expect(icon(container)).toHaveClass(cls);
    }
    expect(screen.getByText(name('notFollowingBack'))).toHaveClass('sr-only');
    expect(secondLine(container)).toHaveTextContent('Following since Sep 30, 2024');
    expect(labels(container)).toEqual([]);
  });

  it.each<[BadgeKey, BadgeMap]>([
    ['notFollowingBack', notBack],
    ['notFollowedBack', { followers: 1727654400, notFollowedBack: true }],
    ['mutuals', mutual],
    ['pending', { pending: 1727654400 }],
  ])('has no icon and no relation word in the list %s', (openList, badges) => {
    const { container } = row(badges, { openList, dateZones: { ...Z, pending: 'local' } });

    expect(icon(container)).toBeNull();
    expect(screen.queryByText(name(openList))).toBeNull();
    expect(secondLine(container)).toHaveTextContent(/2024/);
  });

  it('draws the icon in Followers, where rows can differ', () => {
    const { container } = row(mutual, { openList: 'followers' });

    expect(icon(container)).not.toBeNull();
    expect(labels(container)).toEqual([]);
  });

  it('names the relation on an undated row in "all"', () => {
    const { container } = row({ followers: true, notFollowedBack: true }, { openList: 'all' });

    expect(icon(container)).not.toBeNull();
    expect(secondLine(container)).toHaveTextContent(name('notFollowedBack'));
    expect(screen.getByText(name('notFollowedBack'))).not.toHaveClass('sr-only');
  });

  // The date is the one fact of the row: it may move to a second line, but it is never cut or split.
  it('keeps the date in one piece and lets the sentence break before it', () => {
    const { container } = row(notBack, { openList: 'all' });

    expect(secondLine(container)?.textContent).toContain('since Sep\xa030,\xa02024');
    expect(secondLine(container)?.querySelector('.truncate')).toBeNull();
  });

  it('lets an undated relation word wrap too, with the icon on the first line', () => {
    const { container } = row({ followers: true, notFollowedBack: true }, { openList: 'all' });

    expect(secondLine(container)?.querySelector('.truncate')).toBeNull();
    expect(secondLine(container)).toHaveClass('items-start');
  });

  it('has no second line on an undated row of a single list', () => {
    const { container } = row(
      { following: true, notFollowingBack: true },
      { openList: 'notFollowingBack' }
    );

    expect(secondLine(container)).toBeNull();
  });

  it('keeps the rare badges as words, in sentence case and one weight', () => {
    const { container } = row({ ...mutual, close: true, unfollowed: true }, { openList: 'all' });

    expect(labels(container)).toEqual([name('close'), name('unfollowed')]);
    for (const chip of container.querySelectorAll('[data-slot="row-labels"] > span')) {
      expect(chip).toHaveClass('font-semibold');
      expect(chip).not.toHaveClass('font-bold', 'uppercase', 'border');
    }
  });

  it('draws no label box when there is nothing to put in it', () => {
    const { container } = row({ unfollowed: 1700000000 }, { openList: 'unfollowed' });

    expect(container.querySelector('[data-slot="row-labels"]')).toBeNull();
  });

  it('keeps the labels box for a mark', () => {
    const { container } = row(
      { unfollowed: 1700000000 },
      { openList: 'unfollowed', markState: 'kept' }
    );

    expect(container.querySelector('[data-slot="row-labels"] > [data-mark="kept"]')).not.toBeNull();
  });

  it('puts labels under the text on phones and at the end of the row from md', () => {
    const { container } = row({ ...mutual, close: true }, { openList: 'all' });

    const box = container.querySelector('[data-slot="row-labels"]') as HTMLElement;
    expect(box).toHaveClass('flex-wrap', 'mt-1.5', 'md:mt-0');
    expect(box.parentElement).toHaveClass('flex-col', 'md:flex-row');
    expect(box.parentElement?.lastElementChild).toBe(box);
  });

  it('draws the hairline above every row but the first', () => {
    const first = row(notBack);
    expect(screen.getByRole('article')).not.toHaveClass('before:bg-border');
    first.unmount();

    row(notBack, { index: 1, totalCount: 2 });
    expect(screen.getByRole('article')).toHaveClass('before:bg-border');
    expect(screen.getByRole('article')).not.toHaveClass('border-b', 'last:border-0');
  });

  it('keeps its focus outline inside the row and as round as the card that clips it', () => {
    row(notBack);

    expect(screen.getByRole('link')).toHaveClass(
      'focus-visible:relative',
      'focus-visible:outline-3',
      'focus-visible:-outline-offset-3',
      'focus-visible:rounded-4xl'
    );
    expect(LIST_CARD.split(' ')).toContain('rounded-4xl');
  });

  it('shows where a row leads with an arrow that screen readers skip and RTL mirrors', () => {
    const { container } = row(notBack);

    const arrow = container.querySelector('[data-slot="row-arrow"]');
    expect(arrow).toHaveAttribute('aria-hidden', 'true');
    expect(arrow).toHaveClass('rtl:-scale-x-100');
  });

  it('still reports every badge of the account on a press', () => {
    const onAccountClick = vi.fn();
    const onProfileOpen = vi.fn();
    row(notBack, { openList: 'notFollowingBack', onAccountClick, onProfileOpen });

    fireEvent.click(screen.getByRole('link'));

    expect(onAccountClick).toHaveBeenCalledWith(['following', 'notFollowingBack']);
    expect(onProfileOpen.mock.calls[0]![1]).toBe(notBack);
  });
});

describe('AccountItem in a ready-made list', () => {
  const mutual = { following: 1727654400, followers: 1790726400, mutuals: true } as BadgeMap;

  it('shows the date the list is built on, not the later one of the two', () => {
    row(mutual, { openList: 'following', readyMade: 'followedOver5y' });
    expect(screen.getByText('Following since Sep 30, 2024')).toBeInTheDocument();
  });

  it('leaves the date of the others as it was', () => {
    row(mutual, { openList: 'following' });
    expect(screen.queryByText('Following since Sep 30, 2024')).not.toBeInTheDocument();
  });

  it('does not say "Close friend" on every row of the close friends', () => {
    const close = { following: true, notFollowingBack: true, close: true } as BadgeMap;
    const { container } = row(close, { openList: 'notFollowingBack', readyMade: 'closeNotBack' });
    expect(container.querySelector('[data-slot="row-labels"]')).toBeNull();
  });
});
