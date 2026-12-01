import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock(resultsEN));

import { ResultsLoadingStatus } from '@/components/results/ResultsLoadingStatus';

describe('ResultsLoadingStatus', () => {
  it('should announce loading once and clear when ready', () => {
    const { rerender } = render(<ResultsLoadingStatus busy />);

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Loading your results');
    expect(status).toHaveClass('sr-only');

    rerender(<ResultsLoadingStatus busy={false} />);

    expect(screen.getByRole('status')).toHaveTextContent('');
  });
});
