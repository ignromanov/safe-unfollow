import { AccountItem, type AccountItemProps } from '@/components/AccountItem';
import type { BadgeMap, DateZones } from '@/core/types';
import { createFollowDateFormatter } from '@/lib/follow-dates';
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
