import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { initRealI18n } from '@tests/utils/real-i18n';
import { ResultsHeading } from '@/components/results/ResultsHeading';

vi.unmock('react-i18next');

type Props = ComponentProps<typeof ResultsHeading>;
const heading = (overrides: Partial<Props> = {}) => (
  <ResultsHeading
    openList="notFollowingBack"
    filterCount={1}
    count={150}
    matches={null}
    truncated="not-applicable"
    {...overrides}
  />
);
const h1 = () => screen.getByRole('heading', { level: 1 });

describe('ResultsHeading', () => {
  beforeAll(initRealI18n);

  it.each<[Partial<Props>, string]>([
    [{ count: 150 }, '150 don’t follow you back'],
    [{ count: 1 }, '1 doesn’t follow you back'],
    [{ count: 1500 }, '1,500 don’t follow you back'],
    [{ openList: 'followers', count: 1 }, '1 person follows you'],
    [{ openList: 'all', count: 1180 }, '1,180 accounts in this file'],
    [{ openList: 'pending', count: 2 }, '2 haven’t answered yet'],
  ])('says the answer for %o', (props, text) => {
    render(heading(props));

    expect(h1()).toHaveTextContent(text);
  });

  it('names a rare list and puts the count under it', () => {
    render(heading({ openList: 'restricted', count: 3 }));

    expect(h1()).toHaveTextContent(/^Restricted$/);
    expect(screen.getByText('3 accounts')).toBeInTheDocument();
  });

  it('never says who does not follow back on an incomplete export', () => {
    render(heading({ truncated: 'followers' }));

    expect(h1()).toHaveTextContent('Not following back');
    expect(screen.queryByText(/follow you back/)).toBeNull();
    expect(screen.getByText('≈150 accounts')).toBeInTheDocument();
  });

  it('marks only the affected lists as approximate on an incomplete export', () => {
    render(heading({ openList: 'following', count: 600, truncated: 'followers' }));

    expect(h1()).toHaveTextContent(/^Following$/);
    expect(screen.getByText('600 accounts')).toBeInTheDocument();
  });

  it('counts the combined filters, with the number of accounts under them', () => {
    render(heading({ openList: null, filterCount: 2, count: 12 }));

    expect(h1()).toHaveTextContent('2 filters');
    expect(screen.getByText('12 accounts')).toBeInTheDocument();
  });

  it('gives only the name while the count is unknown', () => {
    render(heading({ count: null, matches: 4 }));

    expect(h1()).toHaveTextContent(/^Not following back$/);
    expect(screen.queryByText(/account|of/)).toBeNull();
  });

  it('adds how many match during a search', () => {
    render(heading({ matches: 12 }));

    expect(h1()).toHaveTextContent('150 don’t follow you back');
    expect(screen.getByText('12 of 150')).toBeInTheDocument();
  });

  it('keeps one live region while the text changes, holding the heading once', () => {
    const { container, rerender } = render(heading({ count: null }));
    const region = container.querySelector('[aria-live="polite"]');

    rerender(heading());

    expect(container.querySelector('[aria-live="polite"]')).toBe(region);
    // Atomic would re-read the whole heading on every keystroke of a search.
    expect(region).not.toHaveAttribute('aria-atomic');
    expect(region).toHaveTextContent(/^150 don’t follow you back$/);
  });
});
