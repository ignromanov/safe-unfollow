import { render, screen, within } from '@testing-library/react';
import { describe, it, expect } from 'vitest';

import { ResultsSkeleton } from '@/components/ResultsSkeleton';
import { ACTION_CLASS } from '@/components/results/action-class';
import { LOADING_ROWS, READY_MADE_ROW } from '@/components/results/layout-class';
import { MAIN_LISTS } from '@/components/results/list-visuals';
import resultsEN from '@/locales/en/results.json';

describe('ResultsSkeleton', () => {
  it('should announce itself as busy rather than as content', () => {
    render(<ResultsSkeleton />);

    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-busy', 'true');
  });

  it('should reuse the list skeleton instead of drawing its own', () => {
    render(<ResultsSkeleton />);

    expect(screen.getByTestId('account-list-skeleton')).toBeInTheDocument();
    expect(screen.getAllByTestId('account-row-skeleton')).toHaveLength(LOADING_ROWS);
  });

  it('should show and say no text: what it lays out is there for its height only', () => {
    const { container } = render(<ResultsSkeleton />);

    const texts = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    let count = 0;
    while (texts.nextNode()) {
      const parent = texts.currentNode.parentElement!;
      expect(parent.closest('.invisible'), parent.outerHTML).not.toBeNull();
      expect(parent.closest('[aria-hidden="true"]'), parent.outerHTML).not.toBeNull();
      count++;
    }
    expect(count).toBeGreaterThan(0);
  });

  it('should take its height from the real names and buttons, which wrap in some languages', () => {
    render(<ResultsSkeleton />);

    const names = screen.getAllByTestId('rail-item-skeleton').map(item => item.textContent);
    expect(names).toEqual([
      ...MAIN_LISTS.map(list =>
        list === 'pending' ? resultsEN.lists.names.pending : resultsEN.badges[list]
      ),
      resultsEN.lists.allLists,
    ]);
    const actions = within(screen.getByTestId('actions-skeleton'));
    expect(actions.getByText(resultsEN.cleanup.start.open)).toHaveClass(...ACTION_CLASS.split(' '));
    expect(actions.getByText(resultsEN.export.trigger)).toHaveClass(...ACTION_CLASS.split(' '));
  });

  it('should reserve the rail: the main lists and "All lists"', () => {
    // The skeleton exists to hold the layout still across the swap. Dropping the rail
    // would shift everything below it by its height once the data arrives.
    render(<ResultsSkeleton />);

    expect(screen.getAllByTestId('rail-item-skeleton')).toHaveLength(MAIN_LISTS.length + 1);
  });

  it('should reserve the two actions, except on the sample, which has none', () => {
    const { rerender } = render(<ResultsSkeleton />);
    expect(screen.getByTestId('actions-skeleton').children).toHaveLength(2);

    rerender(<ResultsSkeleton isSample />);
    expect(screen.queryByTestId('actions-skeleton')).toBeNull();
  });

  it('should reserve the row of ready-made lists, except on the sample, which has none', () => {
    const { rerender } = render(<ResultsSkeleton />);
    expect(screen.getByTestId('ready-made-skeleton')).toHaveClass(...READY_MADE_ROW.split(' '));

    rerender(<ResultsSkeleton isSample />);
    expect(screen.queryByTestId('ready-made-skeleton')).toBeNull();
  });
});
