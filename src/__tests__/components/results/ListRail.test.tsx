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

// jsdom lays nothing out: the scroller is 300px wide and the test places the items in it.
const SCROLLER = { left: 0, right: 300 };
let placed: Record<string, { left: number; right: number }> = {};

describe('ListRail', () => {
  const scrollBy = vi.fn();

  beforeAll(initRealI18n);
  beforeEach(() => {
    scrollBy.mockReset();
    placed = {};
    // jsdom has no scrollBy.
    Element.prototype.scrollBy = scrollBy;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element
    ) {
      const label = this.getAttribute('aria-label');
      const { left, right } = this.classList.contains('overflow-x-auto')
        ? SCROLLER
        : (placed[label ?? ''] ?? { left: 100, right: 178 });
      return { left, right, width: right - left } as DOMRect;
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete (Element.prototype as Partial<Element>).scrollBy;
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

  const PENDING = 'Pending requests, 20';

  it('brings an open list that is out of view on arrival, clear of the end fade', () => {
    placed = { [PENDING]: { left: 390, right: 468 } };

    render(rail({ openList: 'pending' }));

    // 468 has to end up 21px inside the scroller's 300: the 18px fade and the 3px focus ring.
    expect(scrollBy).toHaveBeenCalledExactlyOnceWith({ left: 189, behavior: 'instant' });
    expect(scrollBy.mock.contexts[0]).toBe(item(/Pending requests/).parentElement);
  });

  it('brings a newly opened list into view', () => {
    placed = { [PENDING]: { left: -60, right: 18 } };
    const { rerender } = render(rail());
    expect(scrollBy).not.toHaveBeenCalled();

    rerender(rail({ openList: 'pending' }));

    // -60 has to end up 12px inside the start edge.
    expect(scrollBy).toHaveBeenCalledExactlyOnceWith({ left: -72, behavior: 'instant' });
  });

  it('mirrors the two edges in a right-to-left page', () => {
    placed = { [PENDING]: { left: -168, right: -90 } };

    render(<div dir="rtl">{rail({ openList: 'pending' })}</div>);

    expect(scrollBy).toHaveBeenCalledExactlyOnceWith({ left: -189, behavior: 'instant' });
  });

  describe('focus on a list half behind the fade', () => {
    const MUTUALS = 'Mutuals, 40';
    const focus = (focusVisible: boolean, dir: 'ltr' | 'rtl' = 'ltr') => {
      const matches = Element.prototype.matches;
      vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
        this: Element,
        selector: string
      ) {
        return selector === ':focus-visible' ? focusVisible : matches.call(this, selector);
      });
      render(<div dir={dir}>{rail()}</div>);
      item(/Mutuals/).focus();
    };

    it('brings it clear of the fade with its ring, for the keyboard', () => {
      placed = { [MUTUALS]: { left: 258, right: 336 } };

      focus(true);

      expect(scrollBy).toHaveBeenCalledExactlyOnceWith({ left: 57, behavior: 'instant' });
    });

    it('does the same in a right-to-left page', () => {
      placed = { [MUTUALS]: { left: -36, right: 42 } };

      focus(true, 'rtl');

      expect(scrollBy).toHaveBeenCalledExactlyOnceWith({ left: -57, behavior: 'instant' });
    });

    it('moves nothing for a press', () => {
      placed = { [MUTUALS]: { left: 258, right: 336 } };
      focus(false);
      expect(scrollBy).not.toHaveBeenCalled();
    });

    it('moves nothing for an item that is already clear', () => {
      focus(true);
      expect(scrollBy).not.toHaveBeenCalled();
    });
  });

  it('keeps focus on the pressed button when the open list changes', () => {
    const { rerender } = render(rail({ openList: 'followers' }));
    const pressed = item(/Mutuals/);
    pressed.focus();

    rerender(rail({ openList: 'mutuals' }));

    expect(pressed).toHaveFocus();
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

  it('marks the parent of an open ready-made list and passes a press on it', () => {
    const onChoose = vi.fn();
    render(
      rail({
        onChoose,
        readyMade: { selected: 'notBackOver3y', counts: { notBackOver3y: 64 }, onChoose: vi.fn() },
      })
    );
    const parent = item(/^Not following back/);
    expect(parent).toHaveAttribute('aria-current', 'true');
    fireEvent.click(parent);
    expect(onChoose).toHaveBeenCalledExactlyOnceWith('notFollowingBack');
  });
});
