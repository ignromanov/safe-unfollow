import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { renderWithRouter } from '@/__tests__/test-utils';
import { createI18nMock } from '@/__tests__/utils/mockI18n';
import resultsEN from '@/locales/en/results.json';

vi.mock('react-i18next', () => createI18nMock(resultsEN));

import { TruncatedFileCaveat } from '@/components/TruncatedFileCaveat';

it.each([
  ['/results', '/docs/instagram-export#step-3-set-date-range-to-all-time'],
  ['/es/results', undefined],
])('on %s the English-only article is linked as %s', (path, href) => {
  renderWithRouter(<TruncatedFileCaveat truncated="followers" />, { initialEntries: [path] });

  expect(screen.getByText(resultsEN.caveat.truncated.followers.title)).toBeInTheDocument();
  expect(screen.queryByRole('link')?.getAttribute('href')).toBe(href);
});
