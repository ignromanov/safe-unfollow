import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { initRealI18n } from '@tests/utils/real-i18n';
import { SearchMatches } from '@/components/results/SearchMatches';

vi.unmock('react-i18next');

describe('SearchMatches', () => {
  beforeAll(initRealI18n);

  it('says how many match, in a polite region that was there before the text', () => {
    const { container, rerender } = render(<SearchMatches count={150} matches={null} />);
    const region = container.querySelector('[aria-live="polite"]')!;
    expect(region).toBeEmptyDOMElement();

    rerender(<SearchMatches count={150} matches={12} />);

    expect(container.querySelector('[aria-live]')).toBe(region);
    expect(region).toHaveTextContent(/^12 of 150$/);
  });

  it('says nothing while the size of the list is not known', () => {
    render(<SearchMatches count={null} matches={12} />);

    expect(screen.queryByText(/12/)).toBeNull();
  });
});
