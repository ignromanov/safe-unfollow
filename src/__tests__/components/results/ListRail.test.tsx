import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { listCounts, listPickerProps } from '@tests/utils/list-picker-props';
import { initRealI18n } from '@tests/utils/real-i18n';
import { ListRail } from '@/components/results/ListRail';

vi.unmock('react-i18next');

const rail = (overrides: Parameters<typeof listPickerProps>[0] = {}, menuOpen = false) => (
  <ListRail {...listPickerProps(overrides)} onOpenMenu={vi.fn()} menuOpen={menuOpen} />
);
const buttons = () =>
  within(screen.getByRole('navigation', { name: 'Your lists' })).getAllByRole('button');
const item = (name: RegExp) => screen.getByRole('button', { name });

describe('ListRail', () => {
  const scrollIntoView = vi.fn();

  beforeAll(initRealI18n);
  beforeEach(() => {
    scrollIntoView.mockReset();
    // jsdom has no scrollIntoView.
    Element.prototype.scrollIntoView = scrollIntoView;
  });
  afterEach(() => {
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  it('shows the main lists and then All lists', () => {
    render(rail());

    expect(buttons().map(b => b.getAttribute('aria-label') ?? b.textContent)).toEqual([
      'Not following back, 150',
      'Unfollowed by you, 80',
      'Not followed back, 60',
      'Mutuals, 40',
      'Pending requests, 20',
      'All lists',
    ]);
  });

  it('marks the open list as current', () => {
    render(rail({ openList: 'mutuals' }));

    expect(item(/Mutuals/)).toHaveAttribute('aria-current', 'true');
    expect(item(/Not following back/)).not.toHaveAttribute('aria-current');
  });

  it('hides empty lists', () => {
    render(rail({ counts: listCounts({ pending: 0 }) }));

    expect(screen.queryByRole('button', { name: /Pending requests/ })).not.toBeInTheDocument();
  });

  it('keeps the open list even when it is empty', () => {
    render(rail({ openList: 'pending', counts: listCounts({ pending: 0 }) }));

    expect(item(/Pending requests/)).toHaveTextContent('0');
  });

  it('puts a list from outside first', () => {
    render(rail({ openList: 'followers' }));

    expect(buttons()[0]).toHaveAccessibleName('Followers, 500');
  });

  it('keeps the open list in view', () => {
    const { rerender } = render(rail());
    expect(scrollIntoView).not.toHaveBeenCalled();

    rerender(rail({ openList: 'pending' }));

    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'nearest', inline: 'nearest' });
    expect(scrollIntoView.mock.contexts[0]).toBe(item(/Pending requests/));
  });

  it('marks doubtful counts', () => {
    render(rail({ truncated: 'followers' }));

    expect(item(/Not following back/)).toHaveTextContent('≈150');
    expect(item(/Not following back/)).toHaveAccessibleName('Not following back, about 150');
    expect(item(/Unfollowed by you/)).toHaveTextContent('80');
    expect(item(/Unfollowed by you/)).not.toHaveTextContent('≈');
  });

  it('shortens a count above 9,999 and keeps the full number in the name', () => {
    render(rail({ counts: listCounts({ notFollowingBack: 12_345, mutuals: 9_999 }) }));

    const big = item(/Not following back/);
    expect(big).toHaveTextContent('12K');
    expect(big).toHaveAccessibleName('Not following back, 12,345');
    expect(item(/Mutuals/)).toHaveTextContent('9,999');
  });

  it('shows no numbers when counts are missing', () => {
    render(rail({ counts: null }));

    expect(buttons()).toHaveLength(6);
    expect(screen.getByRole('navigation')).not.toHaveTextContent(/\d/);
  });

  it('reports the chosen list and the request for the menu', () => {
    const onChoose = vi.fn();
    const onOpenMenu = vi.fn();
    render(
      <ListRail {...listPickerProps({ onChoose })} onOpenMenu={onOpenMenu} menuOpen={false} />
    );

    fireEvent.click(item(/Mutuals/));
    fireEvent.click(item(/All lists/));

    expect(onChoose).toHaveBeenCalledExactlyOnceWith('mutuals');
    expect(onOpenMenu).toHaveBeenCalledOnce();
  });

  it('says whether the menu is open', () => {
    render(rail({}, true));

    expect(item(/All lists/)).toHaveAttribute('aria-expanded', 'true');
  });
});
