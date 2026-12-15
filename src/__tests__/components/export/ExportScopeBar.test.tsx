import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock(resultsEN));

import { ExportScopeBar } from '@/components/export/ExportScopeBar';

const scope = resultsEN.export.scope;

describe('ExportScopeBar', () => {
  describe('when the file is the free sample', () => {
    it('should say both numbers and what Pro opens, in words', () => {
      render(<ExportScopeBar rows={10} total={1284} isPro={false} />);

      expect(screen.getByText('10 of 1,284 in this list')).toBeInTheDocument();
      expect(screen.getByText(scope.free)).toBeInTheDocument();
      expect(screen.getByText('1,274 more with Pro')).toBeInTheDocument();
    });

    // 10 of 1,284 is under 1%: drawn to scale, the free part would vanish.
    it('should keep the free part visible however long the list', () => {
      const { container } = render(<ExportScopeBar rows={10} total={1284} isPro={false} />);
      const [free, locked] = Array.from(
        container.querySelectorAll<HTMLElement>('[aria-hidden="true"] > span')
      );

      expect(free.style.minWidth).toBe('5px');
      expect(parseFloat(free.style.width)).toBeCloseTo(0.78, 1);
      expect(locked.className).toContain('repeating-linear-gradient');
    });

    // The words carry the state; the bar only decorates them.
    it('should hide the bar from assistive technology', () => {
      const { container } = render(<ExportScopeBar rows={10} total={42} isPro={false} />);

      expect(container.querySelector('.bg-muted')).toHaveAttribute('aria-hidden', 'true');
    });
  });

  describe('when the reader has Pro', () => {
    it('should draw the whole list, with no hatch and no Pro line', () => {
      const { container } = render(<ExportScopeBar rows={1284} total={1284} isPro />);

      expect(screen.getByText('1,284 of 1,284 in this list')).toBeInTheDocument();
      expect(screen.getByText(scope.pro)).toBeInTheDocument();
      expect(screen.queryByText(/more with Pro/)).not.toBeInTheDocument();
      expect(container.innerHTML).not.toContain('repeating-linear-gradient');
    });
  });
});
