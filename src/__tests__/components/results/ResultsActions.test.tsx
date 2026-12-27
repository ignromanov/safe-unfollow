import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { initRealI18n } from '@tests/utils/real-i18n';
import { ResultsExportControls } from '@/components/export/ResultsExportControls';
import { cleanupEntryOf } from '@/components/results/cleanup-entry';
import { ResultsActions } from '@/components/results/ResultsActions';
import { cleanupTelemetry } from '@/lib/stats/cleanup-events';

vi.unmock('react-i18next');
vi.mock('@/hooks/useProExport', () => ({
  useProExport: () => ({ isEnabled: true, isUnlocked: false }),
}));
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

const exportProps = {
  fileHash: 'hash',
  indices: [0, 1],
  totalCount: 3,
  filters: ['notFollowingBack' as const],
  searchApplied: false,
  listName: 'Not following back',
  listState: 'settled' as const,
};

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

  it('holds the place of Start cleanup while the queue loads, so Export never changes shape', () => {
    const { container, unmount } = renderActions({ cleanup: 'loading' });
    const place = container.querySelector('[data-slot="cleanup-place"]');
    const whileLoading = exportButton().outerHTML;

    expect(place).toHaveClass('invisible');
    expect(place).toHaveAttribute('aria-hidden', 'true');
    expect(place).not.toHaveAttribute('tabindex');
    expect(cleanupLink()).toBeNull();
    unmount();

    const ready = renderActions();
    expect(ready.container.querySelector('[data-slot="cleanup-place"]')).toBeNull();
    expect(cleanupLink()).toHaveTextContent(place!.textContent!);
    expect(exportButton().outerHTML).toBe(whileLoading);
  });

  it('holds no place on a list that has no cleanup', () => {
    const { container } = renderActions({ cleanup: 'loading', openList: 'mutuals' });

    expect(container.querySelector('[data-slot="cleanup-place"]')).toBeNull();
    expect(exportButton()).toHaveAttribute('data-variant', 'default');
  });

  // The outlined button has a border and the filled one has none: the padding and the line
  // must leave both under the shared minimum height, or their edges do not line up.
  it('gives both buttons the same height classes', () => {
    renderActions({ renderExport: look => <ResultsExportControls {...look} {...exportProps} /> });

    const heights = (el: HTMLElement) =>
      el.className.split(/\s+/).filter(c => /^(sm:)?(min-)?h-|^py-|^leading-/.test(c));
    const expected = ['h-auto', 'leading-5', 'min-h-11', 'py-2', 'sm:h-auto'];
    expect(heights(cleanupLink()!).sort()).toEqual(expected);
    expect(heights(exportButton()).sort()).toEqual(expected);
  });

  it.each<[string, Partial<Props>]>([
    ['cleanup leads', {}],
    ['the queue loads', { cleanup: 'loading' }],
    ['the export is incomplete', { truncated: 'followers' }],
    ['everything is reviewed', { cleanup: { ...queue, processed: 150, allReviewed: true } }],
    ['there is no queue', { cleanup: null }],
  ])('shows one filled button at most with the real Export when %s', (_, props) => {
    const { container } = renderActions({
      ...props,
      renderExport: look => <ResultsExportControls {...look} {...exportProps} />,
    });

    expect(exportButton()).toBeInTheDocument();
    const filled = container.querySelectorAll(`.${FILLED}:not(.invisible)`);
    expect(filled).toHaveLength(props.cleanup === 'loading' ? 0 : 1);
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

describe('cleanupEntryOf', () => {
  const state = {
    isReady: true,
    loadFailed: false,
    queueTotal: 150,
    queueProcessedCount: 2,
    currentCandidate: { index: 0, username: 'someone', followedAtSeconds: null },
  };

  it('waits for the queue, and stops waiting when it could not be read', () => {
    expect(cleanupEntryOf(true, { ...state, isReady: false })).toBe('loading');
    expect(cleanupEntryOf(true, { ...state, isReady: false, loadFailed: true })).toBeNull();
    expect(cleanupEntryOf(false, state)).toBeNull();
  });

  it('is all reviewed when nobody is left', () => {
    expect(cleanupEntryOf(true, state)).toEqual({
      queueTotal: 150,
      processed: 2,
      allReviewed: false,
    });
    expect(cleanupEntryOf(true, { ...state, currentCandidate: null })).toMatchObject({
      allReviewed: true,
    });
  });
});

describe('ResultsActions on a ready-made list', () => {
  beforeAll(initRealI18n);

  it('should offer the cleanup on the oldest follows, where the queue starts too', () => {
    renderActions({ readyMade: 'notBackOver3y' });
    expect(cleanupLink()).toBeInTheDocument();
  });

  it.each(['closeNotBack', 'notBackLast30d'] as const)(
    'should leave only a filled Export on %s',
    readyMade => {
      renderActions({ readyMade });
      expect(cleanupLink()).toBeNull();
      expect(exportButton()).toHaveAttribute('data-variant', 'default');
    }
  );
});
