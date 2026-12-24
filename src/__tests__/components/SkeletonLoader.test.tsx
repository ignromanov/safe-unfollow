import { vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  AccountListSkeleton,
  AccountRowSkeleton,
  CountPillSkeleton,
  FilterChipsSkeleton,
  StatValueSkeleton,
} from '@/components/SkeletonLoader';
import { SkeletonItem } from '@/components/SkeletonItem';

describe('SkeletonLoader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('AccountListSkeleton', () => {
    it('should render with default count of 5', () => {
      render(<AccountListSkeleton />);

      expect(screen.getByTestId('account-list-skeleton')).toBeInTheDocument();
      expect(screen.getAllByTestId('account-row-skeleton')).toHaveLength(5);
    });

    it('should render with custom count', () => {
      render(<AccountListSkeleton count={3} />);

      expect(screen.getAllByTestId('account-row-skeleton')).toHaveLength(3);
    });

    it('should render with count of 0', () => {
      render(<AccountListSkeleton count={0} />);

      // Should still render the container and header
      expect(screen.getByTestId('account-list-skeleton')).toBeInTheDocument();
      expect(screen.queryByTestId('account-row-skeleton')).not.toBeInTheDocument();
    });

    it('should render with count of 1', () => {
      render(<AccountListSkeleton count={1} />);

      expect(screen.getAllByTestId('account-row-skeleton')).toHaveLength(1);
    });

    it('should draw rows only, as the loaded card has no title bar', () => {
      render(<AccountListSkeleton count={2} />);

      const root = screen.getByTestId('account-list-skeleton');
      const outside = [...root.querySelectorAll('[data-skeleton]')].filter(
        el => !el.closest('[data-testid="account-row-skeleton"]')
      );
      expect(outside).toEqual([]);
    });

    it('should hold each row at the AccountItem box', () => {
      render(<AccountListSkeleton count={1} />);

      const row = screen.getByTestId('account-row-skeleton');
      expect(row).toHaveClass('px-5', 'md:px-8', 'py-4', 'md:py-6');
      // avatar at AccountItem's size
      expect(row.querySelector('.w-11.h-11.rounded-2xl[data-skeleton]')).toBeInTheDocument();
    });

    it('should render two badge pills per row', () => {
      render(<AccountListSkeleton count={1} />);

      const pills = screen
        .getByTestId('account-row-skeleton')
        .querySelectorAll('.rounded-lg[data-skeleton]');
      expect(pills.length).toBe(2);
    });
  });

  describe('FilterChipsSkeleton', () => {
    it('should render the container and header', () => {
      render(<FilterChipsSkeleton />);

      const root = screen.getByTestId('filter-chips-skeleton');
      expect(root.firstElementChild).toHaveAttribute('data-skeleton');
    });

    it('should render 10 chip skeletons of the same size', () => {
      render(<FilterChipsSkeleton />);

      const chips = document.querySelectorAll('.h-8.w-24.rounded-full[data-skeleton]');
      expect(chips.length).toBe(10);
    });
  });

  describe('Accessibility', () => {
    it('should not have any interactive elements', () => {
      render(<AccountListSkeleton count={1} />);
      render(<FilterChipsSkeleton />);

      // Should not have any buttons, links, or other interactive elements
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    it('should be purely visual elements', () => {
      render(<AccountListSkeleton count={1} />);

      // Should only contain div elements (excluding html and body)
      const skeletonContainer = screen.getByTestId('account-list-skeleton');
      const allElements = skeletonContainer.querySelectorAll('*');
      allElements.forEach(element => {
        expect(element.tagName).toBe('DIV');
      });
    });
  });

  describe('Performance', () => {
    it('should render efficiently with large counts', () => {
      const startTime = performance.now();
      render(<AccountListSkeleton count={100} />);
      const endTime = performance.now();

      // Should render quickly even with many items (relaxed for test environment)
      expect(endTime - startTime).toBeLessThan(500);
    });

    it('should not cause memory leaks with many re-renders', () => {
      const { rerender } = render(<AccountListSkeleton count={10} />);

      // Re-render multiple times
      for (let i = 0; i < 10; i++) {
        rerender(<AccountListSkeleton count={10} />);
      }

      // Should still render correctly - check that we have multiple generic elements
      const genericElements = screen.getAllByRole('generic');
      expect(genericElements.length).toBeGreaterThan(0);
    });
  });

  describe('composites on the shared primitive', () => {
    it('should draw every composite from the shared primitive', () => {
      const composites = [
        { el: <StatValueSkeleton />, id: 'stat-value-skeleton' },
        { el: <AccountRowSkeleton />, id: 'account-row-skeleton' },
        { el: <CountPillSkeleton />, id: 'count-pill-skeleton' },
        { el: <AccountListSkeleton count={2} />, id: 'account-list-skeleton' },
        { el: <FilterChipsSkeleton />, id: 'filter-chips-skeleton' },
      ];

      for (const { el, id } of composites) {
        const { unmount } = render(el);
        const root = screen.getByTestId(id);
        const marked = root.hasAttribute('data-skeleton') ? 1 : 0;

        expect(root.querySelectorAll('[data-skeleton]').length + marked).toBeGreaterThan(0);
        expect(root.querySelector('.animate-pulse')).toBeNull();
        expect(root.classList.contains('animate-pulse')).toBe(false);
        unmount();
      }
    });

    it('should reserve the date line only when asked', () => {
      const { unmount } = render(<AccountRowSkeleton />);
      const without = screen
        .getByTestId('account-row-skeleton')
        .querySelectorAll('[data-skeleton]').length;
      unmount();

      render(<AccountRowSkeleton reserveDateLine />);
      const withLine = screen
        .getByTestId('account-row-skeleton')
        .querySelectorAll('[data-skeleton]').length;

      expect(withLine).toBe(without + 1);
    });

    it('should keep SkeletonItem rendering the row skeleton', () => {
      render(<SkeletonItem />);

      expect(screen.getByTestId('account-row-skeleton')).toBeInTheDocument();
    });
  });
});
