import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { initRealI18n } from '@tests/utils/real-i18n';
import { ResultsActions } from '@/components/results/ResultsActions';
import { cleanupTelemetry } from '@/lib/stats/cleanup-events';

vi.unmock('react-i18next');
vi.mock('@/lib/stats/cleanup-events', () => ({ cleanupTelemetry: { queueOpen: vi.fn() } }));

/** Stands in for ResultsExportControls: shows what the row asks of it. */
function ExportStub({ variant, fullWidth }: { variant?: string; fullWidth?: boolean }) {
  return (
    <button type="button" data-variant={variant} data-full-width={String(fullWidth)}>
      Export
    </button>
  );
}

type Props = ComponentProps<typeof ResultsActions>;
const queue = { queueTotal: 150, processed: 0, allReviewed: false };

const renderActions = (overrides: Partial<Props> = {}) =>
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ResultsActions
        openList="notFollowingBack"
        truncated="not-applicable"
        cleanup={queue}
        renderExport={look => <ExportStub {...look} />}
        {...overrides}
      />
    </MemoryRouter>
  );

const cleanupLink = () => screen.queryByRole('link', { name: /cleanup/i });
const exportButton = () => screen.getByRole('button', { name: 'Export' });
const FILLED = 'bg-primary';

describe('ResultsActions', () => {
  beforeAll(initRealI18n);
  beforeEach(() => vi.mocked(cleanupTelemetry.queueOpen).mockClear());

  it('fills Start cleanup and outlines Export on Not following back', () => {
    renderActions();

    expect(cleanupLink()).toHaveTextContent('Start cleanup');
    expect(cleanupLink()).toHaveAttribute('href', '/cleanup');
    expect(cleanupLink()).toHaveClass(FILLED);
    expect(exportButton()).toHaveAttribute('data-variant', 'outline');
  });

  it.each<[string, Partial<Props>]>([
    ['the export is incomplete', { truncated: 'followers' }],
    ['the following list is incomplete', { truncated: 'following' }],
    ['every account is reviewed', { cleanup: { ...queue, processed: 150, allReviewed: true } }],
  ])('outlines Start cleanup and fills Export when %s', (_, props) => {
    renderActions(props);

    expect(cleanupLink()).not.toHaveClass(FILLED);
    expect(exportButton()).toHaveAttribute('data-variant', 'default');
  });

  it.each<[string, Partial<Props>]>([
    ['another list is open', { openList: 'mutuals' }],
    ['filters are combined', { openList: null }],
    ['there is no queue', { cleanup: null }],
    ['the queue is empty', { cleanup: { ...queue, queueTotal: 0 } }],
  ])('offers only a filled, full-width Export when %s', (_, props) => {
    renderActions(props);

    expect(cleanupLink()).toBeNull();
    expect(exportButton()).toHaveAttribute('data-variant', 'default');
    expect(exportButton()).toHaveAttribute('data-full-width', 'true');
  });

  it('says Continue cleanup once something is processed', () => {
    renderActions({ cleanup: { ...queue, processed: 1 } });

    expect(cleanupLink()).toHaveTextContent('Continue cleanup');
  });

  it('counts a press on Start cleanup as coming from the list header', () => {
    renderActions();

    fireEvent.click(screen.getByRole('link', { name: 'Start cleanup' }));

    expect(cleanupTelemetry.queueOpen).toHaveBeenCalledWith('list_header');
  });
});
