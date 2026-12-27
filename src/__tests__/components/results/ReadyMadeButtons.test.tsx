import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { initRealI18n } from '@tests/utils/real-i18n';
import { ReadyMadeButtons } from '@/components/results/ReadyMadeButtons';
import { offeredUnder } from '@/lib/results/ready-made';

vi.unmock('react-i18next');

type Props = ComponentProps<typeof ReadyMadeButtons>;
const row = (overrides: Partial<Props> = {}) => (
  <ReadyMadeButtons
    offered={offeredUnder('notFollowingBack', 'no-skew')}
    counts={{ notBackOver3y: 1204, closeNotBack: 4, notBackLast30d: 12 }}
    selected={null}
    onChoose={vi.fn()}
    {...overrides}
  />
);
const names = () =>
  within(screen.getByRole('group', { name: 'Ready-made lists' }))
    .getAllByRole('button')
    .map(button => button.textContent);

describe('ReadyMadeButtons', () => {
  beforeAll(initRealI18n);

  it('should name each list with its size, in the order of the table', () => {
    render(row());
    expect(names()).toEqual(['Over 3 years 1,204', 'Close friends 4', 'Last 30 days 12']);
  });

  it('should leave out a list without a size', () => {
    render(row({ counts: { closeNotBack: 4 } }));
    expect(names()).toEqual(['Close friends 4']);
  });

  it.each<[string, Partial<Props>]>([
    ['no list has a size', { counts: {} }],
    ['the sizes are not known', { counts: null }],
    ['the open list has no parts', { offered: [] }],
  ])('should draw nothing when %s', (_, props) => {
    const { container } = render(row(props));
    expect(container).toBeEmptyDOMElement();
  });

  it('should start from the first button under another list, and stay put under the same one', () => {
    const { rerender } = render(row());
    const group = screen.getByRole('group');
    group.scrollLeft = 120;

    rerender(row({ offered: offeredUnder('notFollowingBack', 'no-skew') }));
    expect(group.scrollLeft).toBe(120);

    rerender(
      row({
        offered: offeredUnder('notFollowedBack', 'no-skew'),
        counts: { followerOver3y: 3, followerLast30d: 2 },
      })
    );
    expect(group.scrollLeft).toBe(0);
  });

  it('should mark the open one, and keep the focus on the button that was pressed', async () => {
    const onChoose = vi.fn();
    const { rerender } = render(row({ onChoose }));
    const button = screen.getByRole('button', { name: 'Close friends 4' });
    expect(button).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(button);
    expect(onChoose).toHaveBeenCalledExactlyOnceWith('closeNotBack');
    rerender(row({ onChoose, selected: 'closeNotBack' }));

    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('button', { pressed: true })).toEqual([button]);
  });

  it('should say whose list it is where the parent is not named', () => {
    render(
      row({
        offered: offeredUnder('notFollowingBack', 'followers'),
        counts: { followedLast30d: 9, followedOver5y: 30 },
      })
    );
    expect(names()).toEqual(['Following: last 30 days 9', 'Following: over 5 years 30']);
  });
});
