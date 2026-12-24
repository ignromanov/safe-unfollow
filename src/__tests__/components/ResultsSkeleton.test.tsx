import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';

import { ResultsSkeleton } from '@/components/ResultsSkeleton';
import { LOADING_ROWS } from '@/components/results/layout-class';
import { MAIN_LISTS } from '@/components/results/list-visuals';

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

  it('should carry no text, so the prerendered document is identical in every locale', () => {
    // This is the load-bearing property, not a style preference. `/results` is prerendered
    // once per language; a skeleton that reads a translation would make ten documents that
    // differ, and would put i18n on the path of the one render that must not wait for it.
    const { container } = render(<ResultsSkeleton />);

    expect(container.textContent).toBe('');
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
});
