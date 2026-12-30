import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import type { QueueCandidateItem } from '@/hooks/useCleanupQueue';
import { initRealI18n } from '@tests/utils/real-i18n';
import { ResultsExportControls } from '@/components/export/ResultsExportControls';
import { cleanupEntryOf } from '@/components/results/cleanup-entry';
import { ResultsActions } from '@/components/results/ResultsActions';
import { READY_MADE_LISTS, readyMadeList, type ReadyMadeId } from '@/lib/results/ready-made';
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

    expect(cleanupTelemetry.queueOpen).toHaveBeenCalledWith('list_header', undefined);
  });
});

describe('cleanupEntryOf', () => {
  const state = {
    isReady: true,
    queueReady: true,
    loadFailed: false,
    queueTotal: 150,
    queueProcessedCount: 2,
    currentCandidate: { index: 0, username: 'someone', dateSeconds: null } as QueueCandidateItem,
  };

  it('waits for the queue, and stops waiting when it could not be read', () => {
    expect(cleanupEntryOf(true, { ...state, isReady: false }, 40)).toBe('loading');
    expect(cleanupEntryOf(true, { ...state, isReady: false, loadFailed: true }, 40)).toBeNull();
    expect(cleanupEntryOf(false, state, 40)).toBeNull();
  });

  it('does not redraw the rows while the queue of a list is read', () => {
    const reading = { ...state, queueReady: false, queueTotal: 0, currentCandidate: null };
    expect(cleanupEntryOf(true, reading, 40)).toEqual({
      queueTotal: 40,
      processed: 0,
      allReviewed: false,
    });
    expect(cleanupEntryOf(true, reading, null)).toBeNull();
  });

  it('is all reviewed when nobody is left', () => {
    expect(cleanupEntryOf(true, state, 40)).toEqual({
      queueTotal: 150,
      processed: 2,
      allReviewed: false,
    });
    expect(cleanupEntryOf(true, { ...state, currentCandidate: null }, 40)).toMatchObject({
      allReviewed: true,
    });
  });
});

describe('ResultsActions on a ready-made list', () => {
  beforeAll(initRealI18n);
  beforeEach(() => {
    vi.mocked(cleanupTelemetry.queueOpen).mockClear();
    sessionStorage.clear();
  });
  const LIST_KEY = 'su-cleanup-list';
  const open = (readyMade: ReadyMadeId, overrides: Partial<Props> = {}) =>
    renderActions({ openList: readyMadeList(readyMade).parent, readyMade, ...overrides });

  it.each(READY_MADE_LISTS.map(({ id }) => id))('offers the queue in %s', id => {
    open(id);
    const leads = id === 'notBackOver3y' || id === 'pendingOver1y';
    const link = screen.getByRole('link', { name: leads ? 'Start cleanup' : 'Start one by one' });

    expect(link).toHaveAttribute('href', '/cleanup');
    expect(link.classList.contains(FILLED)).toBe(leads);
    expect(exportButton()).toHaveAttribute('data-variant', leads ? 'outline' : 'default');
  });

  it.each([
    ['pendingOver1y', 'Continue cleanup'],
    ['followerOver3y', 'Continue one by one'],
  ] as const)('says Continue in %s once someone in it is marked', (id, name) => {
    open(id, { cleanup: { ...queue, processed: 1 } });
    expect(screen.getByRole('link', { name })).toBeInTheDocument();
  });

  it.each(['following', 'followers', 'pending', 'mutuals'] as const)(
    'offers no queue on the main list %s',
    openList => {
      renderActions({ openList });
      expect(screen.queryByRole('link')).toBeNull();
    }
  );

  it('holds the place of the button this list will have', () => {
    const { container } = open('followerOver3y', { cleanup: 'loading' });
    expect(container.querySelector('[data-slot="cleanup-place"]')).toHaveTextContent(
      'Start one by one'
    );
    expect(exportButton()).toHaveAttribute('data-variant', 'default');
  });

  it('remembers the list and reports only its id', () => {
    const { unmount } = open('followedOver5y');
    fireEvent.click(screen.getByRole('link'));
    expect(sessionStorage.getItem(LIST_KEY)).toBe('followedOver5y');
    expect(cleanupTelemetry.queueOpen).toHaveBeenLastCalledWith('list_header', 'followedOver5y');
    unmount();

    renderActions();
    fireEvent.click(screen.getByRole('link'));
    expect(sessionStorage.getItem(LIST_KEY)).toBeNull();
    expect(cleanupTelemetry.queueOpen).toHaveBeenLastCalledWith('list_header', undefined);
  });
});
