import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/RescuePlanBanner', () => ({
  RescuePlanBanner: () => <div data-testid="rescue-plan-banner" />,
}));

import { ResultsRescueBanner } from '@/components/results/ResultsRescueBanner';

describe('ResultsRescueBanner', () => {
  const props = {
    enabled: true,
    isSample: false,
    filterCounts: { unfollowed: 3 } as never,
    totalCount: 10,
  };

  it('should not render the rescue banner before counts are ready', () => {
    const { rerender } = render(<ResultsRescueBanner {...props} countsStatus="loading" />);
    expect(screen.queryByTestId('rescue-plan-banner')).toBeNull();

    rerender(<ResultsRescueBanner {...props} countsStatus="error" />);
    expect(screen.queryByTestId('rescue-plan-banner')).toBeNull();

    rerender(<ResultsRescueBanner {...props} countsStatus="ready" />);
    expect(screen.getByTestId('rescue-plan-banner')).toBeInTheDocument();
  });

  it('should keep the flag and the sample gate', () => {
    const { rerender } = render(
      <ResultsRescueBanner {...props} enabled={false} countsStatus="ready" />
    );
    expect(screen.queryByTestId('rescue-plan-banner')).toBeNull();

    rerender(<ResultsRescueBanner {...props} isSample countsStatus="ready" />);
    expect(screen.queryByTestId('rescue-plan-banner')).toBeNull();
  });
});
