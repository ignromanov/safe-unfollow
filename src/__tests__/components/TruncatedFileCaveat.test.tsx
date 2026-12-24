import { screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { renderWithRouter } from '@/__tests__/test-utils';
import { initRealI18n } from '@/__tests__/utils/real-i18n';
import resultsEN from '@/locales/en/results.json';

vi.unmock('react-i18next');

import { TruncatedFileCaveat } from '@/components/TruncatedFileCaveat';

const copy = resultsEN.caveat.truncated;

beforeAll(initRealI18n);

it.each([
  ['/results', '/docs/instagram-export#step-3-set-date-range-to-all-time'],
  ['/es/results', undefined],
])('on %s the English-only article is linked as %s', (path, href) => {
  const { container } = renderWithRouter(<TruncatedFileCaveat truncated="followers" />, {
    initialEntries: [path],
  });

  expect(container.querySelector('details a')?.getAttribute('href')).toBe(href);
});

it.each(['followers', 'following'] as const)(
  'for a short %s file shows the title and one line, and folds the rest away',
  verdict => {
    const { container } = renderWithRouter(<TruncatedFileCaveat truncated={verdict} />);
    const details = container.querySelector('details');

    expect(details).not.toHaveAttribute('open');
    expect(screen.getByText(copy.more).closest('summary')).not.toBeNull();
    expect(details).toContainElement(screen.getByText(copy[verdict].body));
    for (const line of [copy[verdict].title, copy[verdict].short]) {
      expect(details).not.toContainElement(screen.getByText(line));
    }
  }
);

describe('on the cleanup queue', () => {
  it.each([
    ['followers', copy.cleanupShort],
    ['following', copy.cleanupShortFollowing],
  ] as const)('a short %s file gets the line about the queue', (verdict, line) => {
    renderWithRouter(<TruncatedFileCaveat truncated={verdict} context="cleanup" />);

    expect(screen.getByText(line)).toBeInTheDocument();
    expect(screen.queryByText(copy[verdict].short)).toBeNull();
  });
});

it.each(['no-skew', 'insufficient-data'] as const)('renders nothing for %s', verdict => {
  const { container } = renderWithRouter(<TruncatedFileCaveat truncated={verdict} />);

  expect(container).toBeEmptyDOMElement();
});
