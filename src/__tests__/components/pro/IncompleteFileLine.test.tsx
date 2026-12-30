import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock(resultsEN));

const caveats = vi.hoisted(() => ({ verdict: 'followers' }));
vi.mock('@/hooks/useUploadCaveats', () => ({
  useUploadCaveats: () => ({ truncatedRelationshipFile: caveats.verdict }),
}));

import { IncompleteFileLine } from '@/components/pro/IncompleteFileLine';

const line = resultsEN.caveat.truncated.paywall;

beforeEach(() => {
  caveats.verdict = 'followers';
  window.history.replaceState(null, '', '/results');
});

it.each([
  ['export', true],
  ['quota', true],
  ['header', false],
  ['ads', false],
  ['sort', false],
  ['expired', false],
] as const)('on a short followers file, opened from %s, is shown: %s', (source, shown) => {
  render(<IncompleteFileLine source={source} />);
  expect(screen.queryByText(line) !== null).toBe(shown);
});

it.each(['following', 'no-skew', 'not-applicable'])('is silent on the verdict %s', verdict => {
  caveats.verdict = verdict;
  render(<IncompleteFileLine source="export" />);
  expect(screen.queryByText(line)).not.toBeInTheDocument();
});

it.each(['/sample', '/ar/sample'])('is silent on %s, whose list is not the stored file', path => {
  window.history.replaceState(null, '', path);
  render(<IncompleteFileLine source="export" />);
  expect(screen.queryByText(line)).not.toBeInTheDocument();
});
