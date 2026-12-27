import type { BadgeKey } from '@/core/types';
import { useListChoices } from '@/hooks/useListChoices';
import type { ReadyMadeId } from '@/lib/results/ready-made';
import {
  abandonPendingStep,
  drainFilterSteps,
  resetFilterSession,
} from '@/lib/stats/filter-session';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

function setup(filters: BadgeKey[], readyMade: ReadyMadeId | null = null) {
  const calls = {
    setFilters: vi.fn((_next: Set<BadgeKey>, record?: () => void) => record?.()),
    openReadyMade: vi.fn((_id: ReadyMadeId, record?: () => void) => record?.()),
    setQuery: vi.fn(),
    trackAction: vi.fn(),
    landOnHeading: vi.fn(),
  };
  const { result } = renderHook(() =>
    useListChoices({ filters: new Set(filters), readyMade, ...calls })
  );
  return { choices: result.current, ...calls };
}

const steps = () => {
  abandonPendingStep();
  return drainFilterSteps();
};

describe('useListChoices with ready-made lists', () => {
  beforeEach(() => {
    abandonPendingStep();
    resetFilterSession();
    drainFilterSteps();
  });

  it('should open a part of the open list and keep the search', () => {
    const { choices, openReadyMade, setQuery } = setup(['notFollowingBack']);
    choices.chooseReadyMade('notBackOver3y', 'ready_made');
    expect(openReadyMade).toHaveBeenCalledWith('notBackOver3y', expect.any(Function));
    expect(setQuery).not.toHaveBeenCalled();
    expect(steps()).toMatchObject([
      {
        readyMade: 'notBackOver3y',
        action: 'enable',
        source: 'ready_made',
        combination: 'notFollowingBack',
      },
    ]);
  });

  it('should drop the search when the list belongs to another one', () => {
    const { choices, setQuery } = setup(['notFollowingBack']);
    choices.chooseReadyMade('followedLast30d', 'ready_made');
    expect(setQuery).toHaveBeenCalledWith('');
    expect(steps()).toMatchObject([{ combination: 'following', replaced: 'notFollowingBack' }]);
  });

  it('should go back to the whole list on a second press of the button', () => {
    const { choices, setFilters, setQuery } = setup(['notFollowingBack'], 'notBackOver3y');
    choices.chooseReadyMade('notBackOver3y', 'ready_made');
    expect(setFilters.mock.calls[0]![0]).toEqual(new Set(['notFollowingBack']));
    expect(setQuery).not.toHaveBeenCalled();
    expect(steps()).toMatchObject([{ readyMade: 'notBackOver3y', action: 'disable' }]);
  });

  it('should do nothing when the open one is chosen in the menu', () => {
    const { choices, setFilters, openReadyMade } = setup(['notFollowingBack'], 'notBackOver3y');
    choices.chooseReadyMade('notBackOver3y', 'list');
    expect(setFilters).not.toHaveBeenCalled();
    expect(openReadyMade).not.toHaveBeenCalled();
    expect(steps()).toEqual([]);
  });

  it('should open the whole parent when it is pressed over its part', () => {
    const { choices, setFilters } = setup(['notFollowingBack'], 'notBackOver3y');
    choices.chooseList('notFollowingBack');
    expect(setFilters.mock.calls[0]![0]).toEqual(new Set(['notFollowingBack']));
    expect(steps()).toMatchObject([
      { readyMade: 'notBackOver3y', action: 'disable', source: 'list' },
    ]);
  });

  it('should still ignore a press on the list that is open whole', () => {
    const { choices, setFilters } = setup(['notFollowingBack']);
    choices.chooseList('notFollowingBack');
    expect(setFilters).not.toHaveBeenCalled();
  });
});
