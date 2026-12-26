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

  expect(container.querySelector('a')?.getAttribute('href')).toBe(href);
});

it('keeps the article link behind the disclosure', () => {
  const { container } = renderWithRouter(<TruncatedFileCaveat truncated="followers" />, {
    initialEntries: ['/results'],
  });

  expect(container.querySelector('details')).toContainElement(container.querySelector('a'));
});

it('announces the title and the short line, not what a press opens', () => {
  const { container } = renderWithRouter(<TruncatedFileCaveat truncated="followers" />);
  const live = screen.getByRole('status');

  expect(live).toContainElement(screen.getByText(copy.followers.title));
  expect(live).toContainElement(screen.getByText(copy.followers.short));
  expect(live).not.toContainElement(container.querySelector('details'));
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
