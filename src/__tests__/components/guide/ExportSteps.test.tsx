import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';

import wizardEN from '@/locales/en/wizard.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';
import { renderWithRouter as render } from '@/__tests__/test-utils';

vi.mock('react-i18next', () => createI18nMock(wizardEN));

import { DateRangeCard } from '@/components/guide/DateRangeCard';
import { ExportSteps } from '@/components/guide/ExportSteps';

const { guide } = wizardEN;

describe('ExportSteps', () => {
  const scrollIntoView = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = scrollIntoView;
  });

  it.each(['app', 'web', 'both'] as const)(
    'names the %s path in the first of four steps',
    variant => {
      render(<ExportSteps variant={variant} />);
      const rows = screen.getAllByRole('listitem');
      expect(rows).toHaveLength(4);
      expect(rows[0]).toHaveTextContent(guide.steps.openExport[variant]);
      expect(rows[1]).toHaveTextContent(guide.steps.createExport);
      expect(rows[2]).toHaveTextContent(guide.dateRange.to);
      expect(rows[2]).toHaveTextContent(guide.dateRange.rest);
      expect(rows[3]).toHaveTextContent(guide.steps.startExport);
    }
  );

  it('marks only the asked step and brings it into view', () => {
    render(<ExportSteps variant="app" current="createExport" />);
    const marked = screen
      .getAllByRole('listitem')
      .filter(row => row.getAttribute('aria-current') === 'step');
    expect(marked).toHaveLength(1);
    expect(marked[0]).toHaveTextContent(guide.steps.createExport);
    expect(scrollIntoView.mock.contexts).toEqual([marked[0]]);
  });

  it('marks nothing and moves nothing when no step is asked for', () => {
    render(<ExportSteps variant="app" />);
    for (const row of screen.getAllByRole('listitem')) {
      expect(row).not.toHaveAttribute('aria-current');
    }
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});

describe('DateRangeCard', () => {
  it('isolates each label and points the arrow the way the language reads', () => {
    const { container } = render(<DateRangeCard />);
    for (const label of [guide.dateRange.label, guide.dateRange.from, guide.dateRange.to]) {
      expect(screen.getByText(label).tagName).toBe('BDI');
    }
    expect(container.querySelector('svg')).toHaveClass('rtl:rotate-180');
  });
});
