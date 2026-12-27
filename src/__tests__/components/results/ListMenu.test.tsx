import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { listCounts, listPickerProps } from '@tests/utils/list-picker-props';
import { initRealI18n } from '@tests/utils/real-i18n';
import { ListMenu } from '@/components/results/ListMenu';

vi.unmock('react-i18next');

const menu = (overrides: Parameters<typeof listPickerProps>[0] = {}) => (
  <ListMenu {...listPickerProps(overrides)} onCombine={vi.fn()} />
);
const names = (group: string) =>
  within(screen.getByRole('group', { name: group }))
    .getAllByRole('button')
    .map(b => b.getAttribute('aria-label'));

describe('ListMenu', () => {
  beforeAll(initRealI18n);

  it('groups the lists and ends with Combine filters', () => {
    render(menu());

    expect(names('Main lists')).toEqual([
      'Not following back, 150',
      'Unfollowed by you, 80',
      'Not followed back, 60',
      'Mutuals, 40',
      'Pending requests, 20',
    ]);
    expect(names('All accounts')).toEqual([
      'Followers, 500',
      'Following, 600',
      'Everyone in this file, 1,180',
    ]);
    expect(screen.getAllByRole('button').at(-1)).toHaveTextContent('Combine filters');
  });

  it('marks the open list as current', () => {
    render(menu({ openList: 'followers' }));

    expect(screen.getByRole('button', { name: /Followers/ })).toHaveAttribute(
      'aria-current',
      'true'
    );
    expect(screen.getByRole('button', { name: /Following,/ })).not.toHaveAttribute('aria-current');
  });

  it('hides empty lists but not the open one', () => {
    render(menu({ openList: 'pending', counts: listCounts({ pending: 0, mutuals: 0 }) }));

    expect(screen.getByRole('button', { name: 'Pending requests, 0' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mutuals/ })).not.toBeInTheDocument();
  });

  it('shows an open list from neither group first among the main lists', () => {
    render(menu({ openList: 'close', counts: listCounts({ close: 7 }) }));

    expect(names('Main lists')[0]).toBe('Close friend, 7');
    expect(screen.getByRole('button', { name: 'Close friend, 7' })).toHaveAttribute(
      'aria-current',
      'true'
    );
  });

  it('shows no numbers when counts are missing', () => {
    const { container } = render(menu({ counts: null }));

    // Eight lists and Combine filters.
    expect(screen.getAllByRole('button')).toHaveLength(9);
    expect(container).not.toHaveTextContent(/\d/);
  });

  it('marks doubtful counts and writes large ones in full', () => {
    render(menu({ truncated: 'following', counts: listCounts({ following: 12_345 }) }));

    const following = screen.getByRole('button', { name: 'Following, about 12,345' });
    expect(following).toHaveTextContent('≈12,345');
    expect(screen.getByRole('button', { name: 'Followers, 500' })).not.toHaveTextContent('≈');
  });

  it('reports the chosen list and the wish to combine', () => {
    const onChoose = vi.fn();
    const onCombine = vi.fn();
    render(<ListMenu {...listPickerProps({ onChoose })} onCombine={onCombine} />);

    fireEvent.click(screen.getByRole('button', { name: /Everyone in this file/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Combine filters' }));

    expect(onChoose).toHaveBeenCalledExactlyOnceWith('all');
    expect(onCombine).toHaveBeenCalledOnce();
  });
});

describe('ListMenu with ready-made lists', () => {
  beforeAll(initRealI18n);

  const readyMade = (overrides = {}) => ({
    selected: null,
    counts: { notBackOver3y: 64, notBackLast30d: 12, followedLast30d: 9 },
    onChoose: vi.fn(),
    ...overrides,
  });

  it('should put the parts of a list under it, in a group with its name', () => {
    const props = readyMade();
    render(menu({ readyMade: props }));

    expect(names('Not following back')).toEqual([
      'Not following back, 150',
      'Over 3 years, 64',
      'Last 30 days, 12',
    ]);
    expect(names('Following')).toEqual(['Following, 600', 'Last 30 days, 9']);

    fireEvent.click(screen.getByRole('button', { name: 'Over 3 years, 64' }));
    expect(props.onChoose).toHaveBeenCalledExactlyOnceWith('notBackOver3y');
  });

  it('should mark the open part and not its parent', () => {
    render(menu({ readyMade: readyMade({ selected: 'notBackOver3y' }) }));

    const current = screen
      .getAllByRole('button')
      .filter(button => button.getAttribute('aria-current') === 'true');
    expect(current.map(button => button.getAttribute('aria-label'))).toEqual(['Over 3 years, 64']);
  });

  it('should hide the parts of a hidden list', () => {
    render(menu({ counts: listCounts({ following: 0 }), readyMade: readyMade() }));
    expect(screen.queryByRole('button', { name: 'Last 30 days, 9' })).not.toBeInTheDocument();
  });
});
