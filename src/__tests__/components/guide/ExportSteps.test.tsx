import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';

import wizardEN from '@/locales/en/wizard.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';
import { renderWithRouter as render } from '@/__tests__/test-utils';

vi.mock('react-i18next', () => createI18nMock(wizardEN));

import { DateRangeCard } from '@/components/guide/DateRangeCard';
import { ExportPath } from '@/components/guide/ExportPath';
import { ExportSteps } from '@/components/guide/ExportSteps';

const { guide } = wizardEN;
const segments = (text: string) => text.split(' › ');
const tile = (row: HTMLElement) => row.firstElementChild as HTMLElement;

describe('ExportPath', () => {
  it('draws the in-app path as rows, each after a blue chevron, with no device to know', () => {
    const { container } = render(<ExportPath />);
    for (const label of [
      guide.path.profile,
      guide.path.account,
      guide.path.accountAlt,
      guide.path.info,
      guide.path.export,
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(container.firstElementChild).toHaveClass('bg-muted');
    // "Profile › ☰", then one chevron in front of each of the three rows below it.
    const chevrons = [...container.querySelectorAll('[aria-hidden="true"]')].filter(
      node => node.textContent === '›'
    );
    expect(chevrons).toHaveLength(4);
    expect(chevrons[0]).toHaveClass('text-primary-strong');
  });
});

describe('ExportSteps', () => {
  const scrollIntoView = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = scrollIntoView;
  });

  it('walks four steps and ends on our own address, not on a fifth number', () => {
    render(<ExportSteps variant="app" />);
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(5);
    for (const part of segments(guide.steps.createExport)) {
      expect(within(rows[1]).getByText(part)).toBeInTheDocument();
    }
    expect(rows[2]).toHaveTextContent(guide.dateRange.to);
    expect(rows[2]).toHaveTextContent(guide.dateRange.rest);
    expect(rows[3]).toHaveTextContent(guide.steps.startExport);

    const address = within(rows[4]).getByText('safeunfollow.app');
    expect(address.tagName).toBe('BDI');
    expect(address.parentElement?.tagName).toBe('STRONG');
    expect(rows[4]).toHaveTextContent(guide.finishTime);
    expect(rows[4].querySelector('svg[aria-label="SafeUnfollow logo"]')).not.toBeNull();
  });

  it('numbers the four steps in 28px tiles', () => {
    render(<ExportSteps variant="app" />);
    const rows = screen.getAllByRole('listitem');
    rows.slice(0, 4).forEach((row, index) => {
      expect(tile(row)).toHaveTextContent(String(index + 1));
      expect(tile(row)).toHaveClass('size-7', 'rounded-[10px]', 'border-primary');
    });
  });

  it('on a phone shows the in-app path, and not the Meta page', () => {
    render(<ExportSteps variant="app" />);
    const first = screen.getAllByRole('listitem')[0];
    expect(within(first).getByText(guide.path.info)).toBeInTheDocument();
    expect(within(first).queryByText(segments(guide.steps.openExport.web)[0])).toBeNull();
  });

  it('on a computer names the Meta page, and not the app menu', () => {
    render(<ExportSteps variant="web" />);
    const first = screen.getAllByRole('listitem')[0];
    for (const part of segments(guide.steps.openExport.web)) {
      expect(within(first).getByText(part)).toBeInTheDocument();
    }
    expect(within(first).queryByText(guide.path.info)).toBeNull();
  });

  it('before the device is known renders both, each hidden by the other media query', () => {
    render(<ExportSteps variant="both" />);
    const first = screen.getAllByRole('listitem')[0];
    const panel = within(first).getByText(guide.path.info).closest('.bg-muted');
    expect(panel).toHaveClass('[@media(hover:hover)]:hidden');
    const web = within(first).getByText(segments(guide.steps.openExport.web)[0]).closest('p');
    expect(web).toHaveClass('[@media(hover:none)]:hidden');
  });

  it('fills the tile of the asked step, marks only it and brings it into view', () => {
    render(<ExportSteps variant="app" current="createExport" />);
    const rows = screen.getAllByRole('listitem');
    const marked = rows.filter(row => row.getAttribute('aria-current') === 'step');
    expect(marked).toEqual([rows[1]]);
    expect(tile(rows[1])).toHaveClass('bg-primary');
    expect(tile(rows[0])).not.toHaveClass('bg-primary');
    expect(scrollIntoView.mock.contexts).toEqual([rows[1]]);
  });

  it('marks nothing and moves nothing when no step is asked for', () => {
    render(<ExportSteps variant="app" />);
    for (const row of screen.getAllByRole('listitem')) {
      expect(row).not.toHaveAttribute('aria-current');
    }
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('puts Pip beside step 4 only when asked, from our own origin, out of the way on short screens', () => {
    const { container, unmount } = render(<ExportSteps variant="app" />);
    expect(container.querySelector('img')).toBeNull();
    unmount();

    render(<ExportSteps variant="app" pip />);
    const step4 = screen.getAllByRole('listitem')[3];
    const img = step4.querySelector('img');
    expect(img).toHaveAttribute('src', '/pip-guide.webp');
    expect(img).toHaveAttribute('alt', '');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('decoding', 'async');
    expect(img).toHaveAttribute('width', '68');
    expect(img).toHaveAttribute('height', '68');
    expect(img).toHaveClass('absolute', '[@media(max-height:600px)]:hidden');
    // Step 4 is as tall as Pip, so he never reaches up over step 3. Not on short screens, where he is hidden.
    expect(step4).toHaveClass('min-h-[59px]', '[@media(max-height:600px)]:min-h-0');
  });

  it('leaves step 4 its own height without Pip', () => {
    render(<ExportSteps variant="app" />);
    expect(screen.getAllByRole('listitem')[3]).not.toHaveClass('min-h-[59px]');
  });
});

describe('DateRangeCard', () => {
  it('isolates each label and points the arrow the way the language reads', () => {
    const { container } = render(<DateRangeCard />);
    for (const label of [guide.dateRange.label, guide.dateRange.from, guide.dateRange.to]) {
      expect(screen.getByText(label).tagName).toBe('BDI');
    }
    expect(container.querySelector('.rtl\\:rotate-180')).not.toBeNull();
  });

  it('keeps the crossed-out value readable on the blue fill', () => {
    render(<DateRangeCard />);
    expect(screen.getByText(guide.dateRange.from)).not.toHaveClass('text-muted-foreground');
  });
});
