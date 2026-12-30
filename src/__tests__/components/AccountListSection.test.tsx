import { vi, beforeAll, beforeEach, afterEach } from 'vitest';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { act, render, screen, fireEvent, waitFor, within } from '@tests/utils/testUtils';
import { renderWithRouter } from '@/__tests__/test-utils';
import resultsEN from '@/locales/en/results.json';
import { initRealI18n } from '@tests/utils/real-i18n';

// The headings and list names have plural forms and formatted numbers.
vi.unmock('react-i18next');

import { AccountListSection } from '@/components/AccountListSection';
import { BADGE_ORDER } from '@/core/badges';
import type { BadgeKey } from '@/core/types';
import { useAccountFiltering } from '@/hooks/useAccountFiltering';
import { useBadgeCounts } from '@/hooks/useBadgeCounts';
import { useUploadCaveats } from '@/hooks/useUploadCaveats';
import { analytics } from '@/lib/analytics';
import { forgetReaderActed, hasReaderActed, markReaderActed } from '@/lib/results/reader-acted';
import { useAppStore } from '@/lib/store';
import { flushEvents } from '@/lib/stats/queue';
import { filterTelemetry } from '@/lib/stats/filter-step-events';
import {
  buildFilterSummary,
  combinationOf,
  drainFilterSteps,
  resetFilterSession,
  resultKeyOf,
} from '@/lib/stats/filter-session';

// Mock the useAccountFiltering hook
vi.mock('@/hooks/useAccountFiltering');

vi.mock('@/hooks/useBadgeCounts');

// The real queue, with `flushEvents` observable: the step hook must flush AFTER
// queueing its step on the way out, because `Layout`'s own flush listener was
// registered first and has already run.
vi.mock('@/lib/stats/queue', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/stats/queue')>();
  return { ...actual, flushEvents: vi.fn(actual.flushEvents) };
});

// Reads IndexedDB, which jsdom does not provide. Mocked so every other test in
// this file renders the clean page, and the caveat tests below opt in.
vi.mock('@/hooks/useUploadCaveats');

// Mock useLanguagePrefix
vi.mock('@/hooks/useLanguagePrefix', () => ({
  useLanguagePrefix: () => '',
}));

// Mock child components
vi.mock('@/components/FilterChips', () => ({
  // The stub reports the `candidateCounts` it was handed, because that prop is
  // the whole point of this feature and nothing else can see it cross this
  // boundary: this file mocks FilterChips wholesale, and FilterChips.test.tsx
  // supplies the prop directly rather than receiving it from the hook.
  // `candidateCounts={filterCounts}` type-checks cleanly — Record is assignable
  // to Record | null — so without this the whole feature could silently revert
  // to all-time counts with `tsc` quiet and the suite green.
  //
  // Rendered as the literal 'null' rather than an empty string so that null (the
  // contract's absence state) and undefined (a drifted mock) are distinguishable.
  FilterChips: ({
    selectedFilters,
    onFiltersChange,
    candidateCounts,
  }: {
    selectedFilters: Set<BadgeKey>;
    onFiltersChange: (filters: Set<BadgeKey>) => void;
    candidateCounts: Record<BadgeKey, number> | null;
  }) => (
    <div data-testid="filter-chips">
      <p>Active filters: {selectedFilters.size}</p>
      <p data-testid="candidate-followers">
        {candidateCounts === null ? 'null' : String(candidateCounts?.followers)}
      </p>
      <button onClick={() => onFiltersChange(new Set(['following']))}>Toggle Following</button>
      <button onClick={() => onFiltersChange(new Set())}>Turn the last one off</button>
    </div>
  ),
}));

vi.mock('@/components/ads/AdSlot', () => ({
  AdSlot: () => <ins className="adsbygoogle" />,
}));

vi.mock('@/components/AccountList', () => ({
  // Like the FilterChips stub above, and for the same reason: nothing else can
  // see what crosses this boundary, and the empty state a reader gets is
  // decided entirely by it.
  //
  // `activeFilter` carried a `presentInExport` flag until fix round 1. It was
  // derived from `filterCounts[badge] > 0`, and a zero cannot mean what that
  // flag claimed: `storeAllAccounts` seeds every badge in `ALL_BADGES` with
  // `count: 0` and writes them unconditionally, so `getBadgeStats` returns 0
  // both for a badge whose file was absent from the download and for one whose
  // file was present and empty. The label is all that survives.
  AccountList: ({
    accountIndices,
    accountCount,
    activeFilter,
    searchActive,
    dateZones,
    onClearFilters,
    emptySearch,
    openList,
    onRowsShown,
  }: {
    onRowsShown?: () => void;
    accountIndices: number[] | null;
    accountCount: number;
    activeFilter?: { label: string };
    searchActive?: boolean;
    dateZones?: Record<string, string> | null;
    onClearFilters?: () => void;
    emptySearch?: { listName: string; matches: number | null; onShowAll: () => void };
    openList: string | null;
  }) => {
    const count = accountIndices === null ? accountCount : accountIndices.length;
    return (
      <div data-testid="account-list">
        <p>Accounts ({count})</p>
        <p data-testid="active-filter-label">{activeFilter ? activeFilter.label : 'undefined'}</p>
        <p data-testid="rows-list">{String(openList)}</p>
        <p data-testid="search-active">{String(searchActive)}</p>
        <p data-testid="date-zones">{JSON.stringify(dateZones)}</p>
        <button onClick={onClearFilters}>Reset the empty list</button>
        <button onClick={onRowsShown}>Rows rendered</button>
        {emptySearch && (
          <button onClick={emptySearch.onShowAll}>
            {`${emptySearch.listName}: ${emptySearch.matches}`}
          </button>
        )}
        {accountIndices !== null && accountIndices.length === 0 && (
          <p>No accounts match your filters</p>
        )}
      </div>
    );
  },
}));

// RescuePlanBanner renders behind a severity-based setTimeout (5-15s) and pulls in
// IntersectionObserver/analytics internals that are out of scope here — mock it like
// the other children above so this file only asserts whether it's called at all.
vi.mock('@/components/RescuePlanBanner', () => ({
  RescuePlanBanner: () => <div data-testid="rescue-plan-banner" />,
}));

const mockUseAccountFiltering = vi.mocked(useAccountFiltering);
const mockUseUploadCaveats = vi.mocked(useUploadCaveats);
const mockUseBadgeCounts = vi.mocked(useBadgeCounts);
const realSetFilters = useAppStore.getState().setFilters;

/** Both caveats quiet unless a test says otherwise. */
const caveats = (overrides: Partial<ReturnType<typeof useUploadCaveats>> = {}) => ({
  followRequestsUnreadable: false,
  unreadableOptionalBadges: [],
  truncatedRelationshipFile: 'not-applicable' as const,
  dateZones: null,
  datesStale: false,
  // The read has settled: every older test renders a page whose caveats are known.
  isRead: true,
  ...overrides,
});

describe('AccountListSection', () => {
  const mockSetQuery = vi.fn();
  const mockSetFilters = vi.fn();

  const defaultProps = {
    fileHash: 'test-hash-123',
    accountCount: 21,
    filename: 'test.zip',
    isSample: false,
  };

  // Default filter counts for most tests
  const defaultFilterCounts = {
    following: 10,
    followers: 15,
    mutuals: 5,
    notFollowingBack: 3,
    notFollowedBack: 2,
    pending: 1,
    permanent: 0,
    restricted: 0,
    close: 2,
    unfollowed: 4,
    dismissed: 1,
  };

  // Deliberately NOT equal to defaultFilterCounts on `followers`: if the two
  // maps agreed, a component handing FilterChips the wrong one would be
  // indistinguishable from one handing it the right one.
  const defaultCandidateCounts = { ...defaultFilterCounts, followers: 42 };

  // Helper function to create mock return value.
  //
  // The three identity fields default to "the result on screen IS the result
  // for the current selection": every older test renders a settled page, and
  // the step tests below override them to render the unsettled one.
  const createMockReturnValue = (overrides: Record<string, unknown> = {}) => {
    const base = createBaseReturnValue(overrides);
    return {
      resultKey: resultKeyOf(base.filters, base.query),
      resultFailed: false,
      candidateCountsFor: combinationOf(base.filters),
      ...base,
    };
  };

  const createBaseReturnValue = (overrides: Record<string, unknown> = {}) =>
    ({
      query: '',
      setQuery: mockSetQuery,
      filteredIndices: null as number[] | null, // null = "show all"
      filters: new Set<BadgeKey>(),
      setFilters: mockSetFilters,
      filterCounts: defaultFilterCounts,
      // Task 3 added this to the hook's return and this task consumes it. A mock
      // missing it renders `undefined`, which the contract says cannot occur —
      // `null` is the absence state — and nothing would catch it, because
      // `tsconfig.json:23-32` excludes the tests (GH#70).
      candidateCounts: defaultCandidateCounts,
      isFiltering: false,
      totalCount: 21,
      hasLoadedData: true,
      processingTime: 0,
      // A settled page unless a test says otherwise (loading-state tests below).
      countsStatus: 'ready',
      retryCounts: vi.fn(),
      listStatus: 'ready',
      retryEngines: vi.fn(),
      wholeFileMatches: null,
      wholeFilePending: false,
      ...(overrides as object),
    }) as ReturnType<typeof createBaseShape> & Record<string, unknown>;

  // The shape only, for the cast above; tests are not type-checked (GH#70),
  // so this is documentation as much as typing.
  const createBaseShape = () => ({ filters: new Set<BadgeKey>(), query: '' });

  /**
   * One description of a page state, handed to its three sources: the filtering hook, the
   * counts hook and the store, which holds the reader's own selection.
   */
  const show = (value: ReturnType<typeof createMockReturnValue>) => {
    mockUseAccountFiltering.mockReturnValue(value);
    mockUseBadgeCounts.mockReturnValue({
      filterCounts: value.filterCounts,
      countsStatus: value.countsStatus,
      retryCounts: value.retryCounts,
    });
    act(() => useAppStore.setState({ filters: value.filters, setFilters: mockSetFilters }));
  };

  /** For tests about an empty selection: the reader chose everyone, so no default applies. */
  const choseEveryone = () => markReaderActed(defaultProps.fileHash);

  // Both are in the DOM, and CSS shows one: the sidebar from `lg`, the rail below it.
  const sidebar = () => screen.getAllByRole('navigation', { name: 'Your lists' })[0]!;
  const rail = () => screen.getAllByRole('navigation', { name: 'Your lists' })[1]!;

  /** The rare badges have no row: they are chosen through "Combine filters". */
  const LABELS = {
    ...resultsEN.badges,
    pending: resultsEN.lists.names.pending,
    all: resultsEN.lists.all,
  };
  const listButton = (nav: HTMLElement, list: keyof typeof LABELS) =>
    within(nav).getByRole('button', { name: new RegExp(`^${LABELS[list]}(,|$)`) });
  const choose = (list: keyof typeof LABELS) => fireEvent.click(listButton(sidebar(), list));
  const openFilterSheet = () =>
    fireEvent.click(within(sidebar()).getByRole('button', { name: 'Combine filters' }));
  const heading = () => screen.getByRole('heading', { level: 1 });

  beforeAll(initRealI18n);

  beforeEach(() => {
    forgetReaderActed();
    vi.clearAllMocks();
    // Module state shared by every test in this file, and by every other file
    // in the run that touches it. Steps survive a reset by design, so drain too.
    resetFilterSession();
    drainFilterSteps();
    show(createMockReturnValue());
    mockUseUploadCaveats.mockReturnValue(caveats());
  });

  /**
   * Themed and routed. The file's `render` (from testUtils) supplies the theme
   * provider but no router, and `renderWithRouter` the reverse; the component
   * now needs both, because it reads the arrival URL from the router rather than
   * from `window.location`.
   */
  const renderThemedRouted = (ui: ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

  /**
   * Drives the file's existing mock; does not replace it.
   *
   * Routed rather than bare: the component reads the arrival URL from the router
   * (`useLocation`) and not from `window.location`, so it now requires a router
   * context exactly as it has one in `routes.tsx`.
   */
  const renderWithFilters = (filters: Set<BadgeKey>, overrides: object = {}) => {
    show(createMockReturnValue({ filters, ...overrides }));
    return renderWithRouter(<AccountListSection {...defaultProps} />);
  };

  /**
   * GH#41. When a follow-requests file is present and unreadable, the request
   * badges fall to 0 and the page reads as "no pending requests". The notice says
   * that the file was not understood. notFollowingBack does not depend on it
   * (GH#406), so nothing here may call that count wrong.
   */
  describe('unreadable follow-requests caveat', () => {
    it('says nothing when the follow-requests files read fine', () => {
      renderWithRouter(<AccountListSection {...defaultProps} />);

      expect(screen.queryByText(resultsEN.caveat.followRequests.title)).not.toBeInTheDocument();
    });

    it('shows the notice when a follow-requests file was unreadable', () => {
      mockUseUploadCaveats.mockReturnValue(caveats({ followRequestsUnreadable: true }));
      renderWithRouter(<AccountListSection {...defaultProps} />);

      expect(screen.getByText(resultsEN.caveat.followRequests.title)).toBeInTheDocument();
      expect(screen.getByText(resultsEN.caveat.followRequests.body)).toBeInTheDocument();
    });

    it('reassures only about counts that survive an unreadable requests file', () => {
      // The body used to end "everything else on this page is unaffected",
      // which was false about the same file: badges.pending and
      // badges.permanent are read from it, so they fall to 0 and FilterChips
      // sweeps them into "empty categories" — the page says "no pending
      // requests" off the file it could not read, and the notice vouched for it.
      const body = resultsEN.caveat.followRequests.body;

      // Followers, Following and Mutuals derive from following.json and
      // followers_*.json alone. They are the only counts safe to name.
      expect(body).toMatch(/followers/i);
      expect(body).toMatch(/following/i);
      expect(body).toMatch(/mutuals/i);
      expect(body).toMatch(/pending/i);
      expect(body).not.toMatch(/everything else/i);
    });

    it('announces politely — the notice arrives after paint, and is advisory', () => {
      mockUseUploadCaveats.mockReturnValue(caveats({ followRequestsUnreadable: true }));
      renderWithRouter(<AccountListSection {...defaultProps} />);

      // role="alert" (the Alert primitive's default) is assertive, and this is
      // inserted into a live region once the stored flag resolves — cutting
      // across a screen reader mid-announcement for something advisory.
      const notice = screen.getByText(resultsEN.caveat.followRequests.title).closest('[role]');
      expect(notice).toHaveAttribute('role', 'status');
    });

    it('keeps the notFollowingBack list rather than suppressing it', () => {
      mockUseUploadCaveats.mockReturnValue(caveats({ followRequestsUnreadable: true }));
      renderWithRouter(<AccountListSection {...defaultProps} />);

      // Suppressing the badge would render "0 Not Following Back", which reads
      // as good news and lies in the other direction — silently, again.
      expect(listButton(rail(), 'notFollowingBack')).toHaveTextContent('3');
    });
  });

  /**
   * GH#117: when any non-request optional file (restricted, close, unfollowed,
   * dismissed) was present and could not be read, its count drops to 0 and
   * `ListRail`/`ListMenu`/`FilterChips` hide it or sweep it into empty
   * categories. This notice tells the reader which lists could not be read.
   */
  describe('unreadable optional files caveat (GH#117)', () => {
    it('says nothing when optional files read fine', () => {
      renderWithRouter(<AccountListSection {...defaultProps} />);

      expect(screen.queryByText(resultsEN.caveat.optionalFiles.title)).not.toBeInTheDocument();
    });

    it('shows the notice naming the affected lists when optional files were unreadable', () => {
      mockUseUploadCaveats.mockReturnValue(
        caveats({ unreadableOptionalBadges: ['close', 'unfollowed'] })
      );
      renderWithRouter(<AccountListSection {...defaultProps} />);

      expect(screen.getByText(resultsEN.caveat.optionalFiles.title)).toBeInTheDocument();
      const notice = screen.getByText(resultsEN.caveat.optionalFiles.title).closest('[role]');
      expect(notice).toHaveAttribute('role', 'status');
      expect(notice).toHaveTextContent(resultsEN.badges.close);
      expect(notice).toHaveTextContent(resultsEN.badges.unfollowed);
    });

    it('holds the notice back until the caveats read settles', () => {
      mockUseUploadCaveats.mockReturnValue(
        caveats({ isRead: false, unreadableOptionalBadges: ['unfollowed'] })
      );
      renderWithRouter(<AccountListSection {...defaultProps} />);

      expect(screen.queryByText(resultsEN.caveat.optionalFiles.title)).not.toBeInTheDocument();
    });

    it('renders alongside FollowRequestsCaveat when both fire on an archive-wide label failure', () => {
      mockUseUploadCaveats.mockReturnValue(
        caveats({
          followRequestsUnreadable: true,
          unreadableOptionalBadges: ['restricted', 'close'],
        })
      );
      renderWithRouter(<AccountListSection {...defaultProps} />);

      expect(screen.getByText(resultsEN.caveat.followRequests.title)).toBeInTheDocument();
      expect(screen.getByText(resultsEN.caveat.optionalFiles.title)).toBeInTheDocument();
    });
  });

  /**
   * The other reason a count here can be wrong, and the one the reader cannot
   * detect at all: Meta's export dialog offers a date range, and picking one
   * filters followers_*.json by entry timestamp while leaving following.json
   * whole. Measured on a real export, notFollowingBack went 95 -> 294 and
   * mutuals 298 -> 99, with no warning anywhere.
   */
  describe('truncated relationship file caveat', () => {
    it('says nothing when both files start around the same time', () => {
      renderWithRouter(<AccountListSection {...defaultProps} />);

      expect(
        screen.queryByText(resultsEN.caveat.truncated.followers.title)
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText(resultsEN.caveat.truncated.following.title)
      ).not.toBeInTheDocument();
    });

    /**
     * The three verdicts with no copy must render nothing — and specifically
     * must not render their own name.
     *
     * `TruncatedFileCaveat` builds its i18n key by interpolating the verdict,
     * and i18next answers a missing key with the key string itself. So a
     * verdict that slipped past the guard would not fail loudly; it would paint
     * `caveat.truncated.insufficient-data.title` into the page, in all ten
     * languages, on every affected upload. That is why the guard is an
     * allow-list over the two verdicts that have copy rather than a `!==` on
     * the one that does not — a sixth verdict added later stays silent by
     * default instead of announcing itself to the reader.
     *
     * `insufficient-data` earns its own line here for a second reason: it is
     * the verdict that means "nothing was checked", and rendering the
     * truncation banner for it would state a defect nobody measured.
     */
    it.each(['no-skew', 'insufficient-data', 'not-applicable'] as const)(
      'renders nothing at all for %s, not even the key',
      verdict => {
        mockUseUploadCaveats.mockReturnValue(caveats({ truncatedRelationshipFile: verdict }));
        const { container } = renderWithRouter(<AccountListSection {...defaultProps} />);

        expect(screen.queryByText(resultsEN.caveat.truncated.followers.title)).toBeNull();
        expect(screen.queryByText(resultsEN.caveat.truncated.following.title)).toBeNull();
        expect(container.textContent).not.toContain('caveat.truncated');
      }
    );

    it('names the short list and the one action that settles it', () => {
      mockUseUploadCaveats.mockReturnValue(caveats({ truncatedRelationshipFile: 'followers' }));
      renderWithRouter(<AccountListSection {...defaultProps} />);

      expect(screen.getByText(resultsEN.caveat.truncated.followers.title)).toBeInTheDocument();
      expect(screen.getByText(resultsEN.caveat.truncated.followers.body)).toBeInTheDocument();
    });

    it('names the other list when the other list is the short one', () => {
      mockUseUploadCaveats.mockReturnValue(caveats({ truncatedRelationshipFile: 'following' }));
      renderWithRouter(<AccountListSection {...defaultProps} />);

      expect(screen.getByText(resultsEN.caveat.truncated.following.title)).toBeInTheDocument();
      expect(
        screen.queryByText(resultsEN.caveat.truncated.followers.title)
      ).not.toBeInTheDocument();
    });

    it('does not tell the reader what Instagram did, only what was observed', () => {
      // A genuinely late-blooming account produces the same shape, so the copy
      // states the observation and the remedy. Asserting the absence of a
      // diagnosis is the only way this stays true through a copy edit.
      const body = resultsEN.caveat.truncated.followers.body;

      expect(body).toMatch(/date range/i);
      expect(body).toMatch(/All time/i);
      expect(body).not.toMatch(/instagram (removed|deleted|hid|truncated)/i);
    });

    it('carries no interpolation, because ten locales would each need a date formatter', () => {
      const block = resultsEN.caveat.truncated;
      const strings = [
        ...Object.values(block.followers),
        ...Object.values(block.following),
      ] as string[];

      for (const value of strings) {
        expect(value).not.toMatch(/\{\{/);
      }
    });

    it('announces politely, for the same reason its sibling does', () => {
      mockUseUploadCaveats.mockReturnValue(caveats({ truncatedRelationshipFile: 'followers' }));
      renderWithRouter(<AccountListSection {...defaultProps} />);

      const notice = screen.getByText(resultsEN.caveat.truncated.followers.title).closest('[role]');
      expect(notice).toHaveAttribute('role', 'status');
    });

    it('shows both notices at once, because they are not alternatives', () => {
      mockUseUploadCaveats.mockReturnValue(
        caveats({ followRequestsUnreadable: true, truncatedRelationshipFile: 'followers' })
      );
      renderWithRouter(<AccountListSection {...defaultProps} />);

      expect(screen.getByText(resultsEN.caveat.followRequests.title)).toBeInTheDocument();
      expect(screen.getByText(resultsEN.caveat.truncated.followers.title)).toBeInTheDocument();
    });
  });

  // The options moved into a sheet, so what this page renders is the trigger,
  // not the chips. Asserting the stub here would only prove a closed dialog
  // still mounts its children, which it does not.
  // The header chip's "twice round" (operator, 2026-11-30): once per tab session,
  // not on every Back, language switch or return to results.
  it('marks the first results view of the tab session for the Pro chip intro, and only that one', async () => {
    sessionStorage.clear();
    const first = renderWithRouter(<AccountListSection {...defaultProps} />);
    await vi.waitFor(() =>
      expect(first.container.querySelector('[data-pro-intro]')).not.toBeNull()
    );
    first.unmount();

    const again = renderWithRouter(<AccountListSection {...defaultProps} />);
    expect(again.container.querySelector('[data-results-view]')).not.toBeNull();
    expect(again.container.querySelector('[data-pro-intro]')).toBeNull();
  });

  it('should render all main components', () => {
    renderWithRouter(<AccountListSection {...defaultProps} />);

    expect(heading()).toHaveTextContent('3 don’t follow you back');
    expect(rail()).toBeInTheDocument();
    expect(sidebar()).toHaveTextContent('test.zip • 21 Total');
    expect(screen.getByPlaceholderText(resultsEN.search.placeholder)).toBeInTheDocument();
    expect(screen.getByTestId('account-list')).toBeInTheDocument();
  });

  /**
   * Task 3: the sheet's accessible name must resolve to a node a sighted user
   * also sees. Before this task the caller passed `aria-label`, which
   * `SheetContent` renders as a real `Title` node but with an `sr-only`
   * class — a passing `aria-labelledby` lookup that proves nothing about what
   * the panel shows on screen. Asserting only "an accessible name exists"
   * cannot go red on that regression, since one already existed; asserting the
   * title node is not `sr-only` can.
   */
  it('gives the filter sheet a visible heading, not only an accessible name', () => {
    renderWithRouter(<AccountListSection {...defaultProps} />);
    openFilterSheet();

    const dialog = screen.getByRole('dialog');
    const labelledBy = dialog.getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();

    const titleNode = document.getElementById(labelledBy as string);
    expect(titleNode).toHaveTextContent(resultsEN.filters.title);
    expect(titleNode?.className).not.toContain('sr-only');
  });

  /**
   * `filter_clear_all` has exactly one call site in the shipped surface: the reset under an
   * empty list. Choosing "Everyone" is a choice of a list and must not add to that series.
   */
  it('should emit filter_clear_all for the empty list reset only', () => {
    show(createMockReturnValue({ filters: new Set<BadgeKey>(['unfollowed', 'pending']) }));
    const filterClearAll = vi.spyOn(analytics, 'filterClearAll');
    renderWithRouter(<AccountListSection {...defaultProps} />);

    choose('all');
    expect(filterClearAll).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Reset the empty list'));

    expect(filterClearAll).toHaveBeenCalledExactlyOnceWith(2);
    expect(mockSetQuery).toHaveBeenLastCalledWith('');
  });

  it('should report a removal from the applied row as a chip disable', () => {
    show(createMockReturnValue({ filters: new Set<BadgeKey>(['unfollowed', 'pending']) }));
    renderWithRouter(<AccountListSection {...defaultProps} />);

    fireEvent.click(
      screen.getByRole('button', {
        name: resultsEN.filters.removeOne.replace('{{label}}', resultsEN.badges.pending),
      })
    );

    const summary = buildFilterSummary();
    expect(summary?.sourceMix).toEqual({ chip: 1 });
  });

  /**
   * The one line that makes this whole task real: the contextual map the hook
   * computes must be the map FilterChips receives.
   *
   * `candidateCounts={filterCounts}` type-checks cleanly, so neither `tsc` nor
   * any other test in the suite would notice the substitution — it would simply
   * revert the feature to the all-time counts Task 3 exists to replace.
   */
  it('should hand FilterChips the contextual counts, not the all-time ones', () => {
    renderWithRouter(<AccountListSection {...defaultProps} />);
    openFilterSheet();

    // 42 is candidateCounts.followers; 15 is filterCounts.followers.
    expect(screen.getByTestId('candidate-followers')).toHaveTextContent('42');
    expect(screen.getByTestId('candidate-followers')).not.toHaveTextContent('15');
  });

  /**
   * And it must pass `null` through unchanged. `null` is every first paint,
   * and any fallback applied on the way — `?? {}`, `?? filterCounts` — turns
   * "not measured yet" into "every badge yields zero", which disables the whole
   * option space on arrival.
   */
  it('should pass a null candidateCounts through without a fallback', () => {
    show(createMockReturnValue({ candidateCounts: null }));
    renderWithRouter(<AccountListSection {...defaultProps} />);
    openFilterSheet();

    expect(screen.getByTestId('candidate-followers')).toHaveTextContent('null');
  });

  describe('stale dates hint', () => {
    const HINT = /Upload your Instagram ZIP again to see follow dates/;

    it('shows the hint for a stale file, and hides it on /sample', () => {
      mockUseUploadCaveats.mockReturnValue(caveats({ datesStale: true }));
      const { unmount } = renderWithRouter(<AccountListSection {...defaultProps} />);
      expect(screen.getByText(HINT)).toBeInTheDocument();
      unmount();

      renderWithRouter(<AccountListSection {...defaultProps} isSample={true} />);
      expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    });

    it('hands the stored zones to AccountList', () => {
      mockUseUploadCaveats.mockReturnValue(caveats({ dateZones: { following: 'local' } }));
      renderWithRouter(<AccountListSection {...defaultProps} />);
      expect(screen.getByTestId('date-zones')).toHaveTextContent('{"following":"local"}');
    });
  });

  it('should show sample data banner when isSample is true', () => {
    renderWithRouter(<AccountListSection {...defaultProps} isSample={true} />);

    expect(screen.getByText(/viewing sample data/i)).toBeInTheDocument();
    expect(screen.getByText(/demo data/i)).toBeInTheDocument();
  });

  it('should not show sample data banner when isSample is false', () => {
    renderWithRouter(<AccountListSection {...defaultProps} isSample={false} />);

    expect(screen.queryByText(resultsEN.sample.banner)).not.toBeInTheDocument();
  });

  it('should handle search input changes', () => {
    renderWithRouter(<AccountListSection {...defaultProps} />);

    const searchInput = screen.getByPlaceholderText(resultsEN.search.placeholder);
    fireEvent.change(searchInput, { target: { value: 'alice' } });

    expect(mockSetQuery).toHaveBeenCalledWith('alice');
  });

  it('should update search input value from hook', () => {
    show(
      createMockReturnValue({
        query: 'alice',
        filteredIndices: [0, 1], // 2 indices
      })
    );

    renderWithRouter(<AccountListSection {...defaultProps} />);

    const searchInput = screen.getByPlaceholderText(
      resultsEN.search.placeholder
    ) as HTMLInputElement;
    expect(searchInput.value).toBe('alice');
  });

  it('reserves room for the clear button only while it is there', () => {
    const view = renderWithRouter(<AccountListSection {...defaultProps} />);
    const field = () => screen.getByPlaceholderText(resultsEN.search.placeholder);
    expect(field()).toHaveClass('pe-4');

    show(createMockReturnValue({ query: 'alice', filteredIndices: [0, 1] }));
    view.rerender(<AccountListSection {...defaultProps} />);
    expect(field()).toHaveClass('pe-12');
  });

  // The pair is measured in muted-text-contrast.test.ts: 4.5:1 or better on --card.
  it('writes the search placeholder in the measured muted colour, on the card', () => {
    renderWithRouter(<AccountListSection {...defaultProps} />);

    expect(screen.getByPlaceholderText(resultsEN.search.placeholder)).toHaveClass(
      'placeholder:text-muted-foreground',
      'bg-card'
    );
  });

  // The clear button unmounts as the query empties; focus must not fall to <body>.
  it('should move focus to the search input when the query is cleared', () => {
    show(createMockReturnValue({ query: 'alice', filteredIndices: [0, 1] }));
    renderWithRouter(<AccountListSection {...defaultProps} />);

    fireEvent.click(screen.getByRole('button', { name: resultsEN.search.clearAriaLabel }));

    expect(mockSetQuery).toHaveBeenCalledWith('');
    expect(document.activeElement).toBe(screen.getByPlaceholderText(resultsEN.search.placeholder));
  });

  it('should pass filters to FilterChips', () => {
    const selectedFilters = new Set<BadgeKey>(['following', 'followers']);

    show(
      createMockReturnValue({
        filters: selectedFilters,
      })
    );

    renderWithRouter(<AccountListSection {...defaultProps} />);

    // Several filters have no list name, so each is named on the page with its own way out.
    const chips = screen.getAllByRole('button', { name: /^Remove .* filter$/ });
    expect(chips.map(chip => chip.textContent)).toEqual([
      resultsEN.badges.following,
      resultsEN.badges.followers,
    ]);
  });

  // The sheet is opened here deliberately, and only for the wiring: this is the
  // one assertion that "Combine filters" actually mounts FilterChips and that its
  // `onFiltersChange` reaches `setFilters`. Everything ABOUT the option space — group headings,
  // disabled options, contextual counts, the null branch — is asserted in
  // FilterChips.test.tsx against the real component, because the stub this file
  // installs cannot answer any of it.
  it('should handle filter changes from FilterChips', () => {
    renderWithRouter(<AccountListSection {...defaultProps} />);

    openFilterSheet();

    const toggleButton = screen.getByText('Toggle Following');
    fireEvent.click(toggleButton);

    expect(mockSetFilters).toHaveBeenCalled();
  });

  it('should pass filtered indices to AccountList', () => {
    const filteredIndices = [0, 1, 2]; // 3 indices

    show(
      createMockReturnValue({
        filteredIndices,
      })
    );

    renderWithRouter(<AccountListSection {...defaultProps} />);

    // AccountList should show correct count
    expect(screen.getByText('Accounts (3)')).toBeInTheDocument();
  });

  it('should handle empty filtered results', () => {
    show(
      createMockReturnValue({
        query: 'nonexistent',
        filteredIndices: [],
      })
    );

    renderWithRouter(<AccountListSection {...defaultProps} />);

    expect(screen.getByText('Accounts (0)')).toBeInTheDocument();
    expect(screen.getByText('No accounts match your filters')).toBeInTheDocument();
  });

  it('should call useAccountFiltering with correct options', () => {
    renderWithRouter(<AccountListSection {...defaultProps} />);

    expect(mockUseAccountFiltering).toHaveBeenCalledWith({
      fileHash: 'test-hash-123',
      accountCount: 21,
      filters: new Set(['notFollowingBack']),
      readyMade: { selected: null, now: expect.any(Number) },
    });
  });

  it('does not render the rescue plan banner while the flag is off', () => {
    renderWithRouter(<AccountListSection {...defaultProps} />);

    expect(screen.queryByTestId('rescue-plan-banner')).not.toBeInTheDocument();
  });

  it('should handle zero filter counts', () => {
    const emptyFilterCounts = {
      following: 0,
      followers: 0,
      mutuals: 0,
      notFollowingBack: 0,
      notFollowedBack: 0,
      pending: 0,
      permanent: 0,
      restricted: 0,
      close: 0,
      unfollowed: 0,
      dismissed: 0,
    };

    show(
      createMockReturnValue({
        filteredIndices: [],
        filterCounts: emptyFilterCounts,
        totalCount: 0,
      })
    );

    renderWithRouter(<AccountListSection {...defaultProps} accountCount={0} />);

    expect(heading()).toHaveTextContent('0 accounts in this file');
    // An empty list is not offered, except the one that is open.
    expect(
      within(sidebar())
        .getAllByRole('button')
        .map(b => b.getAttribute('aria-label'))
    ).toEqual(['Everyone in this file, 0', null]);
  });

  it('has no ad unit', () => {
    // Every ad variable a build can set, and `AdSlot` replaced by an `<ins>` that needs
    // none of them: rendering it here fails whatever its environment says.
    vi.stubEnv('VITE_ADSENSE_CLIENT', 'ca-pub-test');
    vi.stubEnv('VITE_ADSENSE_SLOT_HOME', '111');
    vi.stubEnv('VITE_ADSENSE_SLOT_UPLOAD', '222');
    try {
      const { container } = renderWithRouter(<AccountListSection {...defaultProps} />);

      expect(container.querySelector('[data-ad-name], ins.adsbygoogle')).toBeNull();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  describe('Auto ads script', () => {
    const script = () => document.getElementById('adsbygoogle-js');
    const reportRows = () => fireEvent.click(screen.getByRole('button', { name: 'Rows rendered' }));

    beforeEach(() => {
      vi.stubEnv('VITE_ADSENSE_CLIENT', 'ca-pub-test');
      vi.stubEnv('VITE_AD_PLACEHOLDERS', '');
    });

    afterEach(() => {
      vi.unstubAllEnvs();
      script()?.remove();
    });

    it('starts only once the list reports its rows, and asks for no unit', () => {
      renderWithRouter(<AccountListSection {...defaultProps} />);
      expect(script()).toBeNull();

      reportRows();

      expect(script()).not.toBeNull();
      expect(window.adsbygoogle).toBeUndefined();
    });

    it('does not start for the sample data', () => {
      renderWithRouter(<AccountListSection {...defaultProps} isSample />);

      reportRows();

      expect(script()).toBeNull();
    });
  });

  it('puts the feedback prompt below the list', () => {
    renderWithRouter(<AccountListSection {...defaultProps} />);

    const list = screen.getByTestId('account-list');
    expect(
      list.compareDocumentPosition(screen.getByTestId('feedback-prompt')) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  describe('sticky header', () => {
    it('keeps the heading out of the sticky container, and keeps exactly one h1', () => {
      const { container } = renderThemedRouted(
        <AccountListSection fileHash="abc" accountCount={100} filename="d.zip" />
      );

      const headings = container.querySelectorAll('h1');
      // Relocated, not duplicated: two h1s would be an a11y and SEO regression,
      // which a `md:hidden` / `hidden md:block` pair would quietly introduce.
      expect(headings).toHaveLength(1);

      const sticky = container.querySelector('.sticky') as HTMLElement;
      expect(sticky).not.toBeNull();
      expect(sticky.contains(headings[0]!)).toBe(false);
    });

    it('keeps search and sort inside the sticky container', () => {
      const { container } = renderThemedRouted(
        <AccountListSection fileHash="abc" accountCount={100} filename="d.zip" />
      );

      const sticky = container.querySelector('.sticky') as HTMLElement;
      expect(sticky.querySelector('#account-search')).not.toBeNull();
      expect(within(sticky).getByRole('button', { name: /A to Z$/ })).toBeInTheDocument();
    });
  });

  /**
   * The rule rather than the current markup: no sticky element in this section
   * may declare a top offset that pins it inside the stuck box of the
   * full-width sticky bar above it. Written this way so it can go red from
   * either side — a card given too small an offset, and a search bar moved or
   * grown so that an offset which used to clear it no longer does.
   *
   * Reported on a real desktop browser: the filter card slid under the search
   * bar while scrolling and its applied-filters heading vanished. jsdom
   * performs no layout, so nothing here can observe the overlap — what it can
   * observe is the pair of declarations that produce it.
   */
  describe('sticky layering', () => {
    /**
     * The search bar's own stuck height in px, derived from its classes because
     * jsdom lays nothing out:
     *
     *   container pt-2.5 pb-3   10 + 12                   = 22
     *   input     h-12                                    = 48
     *                                                      ---
     *                                                       70
     *
     * That this number cannot be verified anywhere in the repository is the
     * argument against depending on it: it exists to make the rule checkable,
     * not to be trusted as a measurement of the rendered box.
     */
    const SEARCH_BAR_HEIGHT_PX = 70;

    /** Tailwind's spacing scale: `top-16` is 16 x 4px. */
    const SPACING_PX = 4;

    const tokens = (el: HTMLElement) => el.className.split(/\s+/);

    /** Breakpoint prefixes at which the element is sticky; `''` means always. */
    const stickyAt = (el: HTMLElement) =>
      tokens(el)
        .map(token => /^(?:([a-z]{2}):)?sticky$/.exec(token))
        .filter((match): match is RegExpExecArray => match !== null)
        .map(match => match[1] ?? '');

    /** Declared top offset in px at `breakpoint`, or null when none is declared. */
    const topOffsetPx = (el: HTMLElement, breakpoint: string): number | null => {
      const offsets = new Map<string, number>();
      for (const token of tokens(el)) {
        const match = /^(?:([a-z]{2}):)?top-(\d+)$/.exec(token);
        if (match) offsets.set(match[1] ?? '', Number(match[2]) * SPACING_PX);
      }
      // A breakpoint-specific offset wins there; an unprefixed one still applies.
      return offsets.get(breakpoint) ?? offsets.get('') ?? null;
    };

    it('keeps every sticky element clear of the sticky search bar above it', () => {
      const { container } = renderThemedRouted(
        <AccountListSection fileHash="abc" accountCount={100} filename="d.zip" />
      );

      // The instrument is asserted before anything is measured with it: a
      // selector that matches nothing must say ABSENT rather than satisfy the
      // rule over an empty set. Both of these elements have moved before.
      const bar = container.querySelector('.sticky') as HTMLElement | null;
      expect(bar, 'ABSENT: no unconditionally sticky bar in this section').not.toBeNull();
      expect(
        bar!.querySelector('#account-search'),
        'ABSENT: the sticky element found is not the search bar'
      ).not.toBeNull();

      const barTop = topOffsetPx(bar!, '');
      expect(barTop, 'ABSENT: the sticky search bar declares no top offset').not.toBeNull();

      const floor = barTop! + SEARCH_BAR_HEIGHT_PX;
      for (const element of container.querySelectorAll<HTMLElement>('[class*="sticky"]')) {
        if (element === bar) continue;
        for (const breakpoint of stickyAt(element)) {
          const top = topOffsetPx(element, breakpoint);
          expect(top, `sticky at "${breakpoint}" with no top offset to check`).not.toBeNull();
          // Under this floor the element is pinned inside the bar's stuck box and
          // paints beneath it whatever the DOM order: the bar carries `z-10`, and
          // a positioned element with `z-index: auto` paints at an earlier step.
          expect(top!).toBeGreaterThanOrEqual(floor);
        }
      }
    });
  });

  it('never fills the sort button, so the filled one is the action the page asks for', () => {
    renderWithRouter(<AccountListSection {...defaultProps} />);

    expect(screen.getByRole('button', { name: /A to Z$/ })).not.toHaveClass('bg-primary');
  });

  describe('heading', () => {
    it('should say the answer of the one open list', () => {
      renderWithFilters(new Set<BadgeKey>(['unfollowed']));

      expect(heading()).toHaveTextContent('You unfollowed 4 recently');
    });

    it('should count the filters and the accounts when several are applied', () => {
      renderWithFilters(new Set<BadgeKey>(['unfollowed', 'pending']), { filteredIndices: [0, 1] });

      expect(heading()).toHaveTextContent('2 filters');
      expect(screen.getByText('2 accounts')).toBeInTheDocument();
    });

    it('should count everyone when nothing is applied', () => {
      choseEveryone();
      renderWithFilters(new Set<BadgeKey>());

      expect(heading()).toHaveTextContent('21 accounts in this file');
    });

    it('should add the matches once the searched list is the one on screen', () => {
      const filters = new Set<BadgeKey>(['followers']);
      show(createMockReturnValue({ filters, query: 'al', resultKey: resultKeyOf(filters, '') }));
      const view = renderWithRouter(<AccountListSection {...defaultProps} />);
      expect(screen.queryByText(/ of 15$/)).toBeNull();

      show(createMockReturnValue({ filters, query: 'al', filteredIndices: [0, 1] }));
      view.rerender(<AccountListSection {...defaultProps} />);

      expect(heading()).toHaveTextContent('15 people follow you');
      // Below the field, which stays where it is while the reader types.
      const field = screen.getByPlaceholderText(resultsEN.search.placeholder);
      const line = screen.getByText('2 of 15');
      expect(field.compareDocumentPosition(line)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      expect(line.compareDocumentPosition(screen.getByTestId('account-list'))).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING
      );
    });

    it('should not name a relationship on an incomplete export, and mark the count', () => {
      mockUseUploadCaveats.mockReturnValue(caveats({ truncatedRelationshipFile: 'followers' }));
      renderWithRouter(<AccountListSection {...defaultProps} />);

      expect(heading()).toHaveTextContent(/^Not following back$/);
      expect(screen.getByText('≈3 accounts')).toBeInTheDocument();
      expect(listButton(rail(), 'notFollowingBack')).toHaveTextContent('≈3');
    });
  });
  /**
   * What crosses into AccountList, which decides what the empty state says.
   *
   * This block gated a three-valued `presentInExport` until fix round 1. That
   * flag is gone, and its tests went with it: a suite asserting the behaviour
   * of a deleted feature reads as coverage while gating nothing. What is left
   * is the contract that survives — the label crosses when exactly one filter
   * is applied, and the search box's state crosses because the remove-label
   * depends on it.
   */
  describe('empty-state contract across the AccountList boundary', () => {
    it('should send the label of the single applied filter', () => {
      renderWithFilters(new Set<BadgeKey>(['pending']));

      expect(screen.getByTestId('active-filter-label')).toHaveTextContent(resultsEN.badges.pending);
    });

    it('should name no filter when several are applied', () => {
      // Naming one of several would tell the reader to remove a filter that is
      // not necessarily the one that emptied the list.
      renderWithFilters(new Set<BadgeKey>(['pending', 'unfollowed']));

      expect(screen.getByTestId('active-filter-label')).toHaveTextContent('undefined');
    });

    it('should report the search box as narrowing the list when it has a query', () => {
      // The remove-this-filter label is false whenever this is true, because
      // handleClearFilters empties the search box as well as the filters.
      renderWithFilters(new Set<BadgeKey>(['pending']), { query: 'ab' });

      expect(screen.getByTestId('search-active')).toHaveTextContent('true');
    });

    it('should report the search box as idle when it is empty', () => {
      renderWithFilters(new Set<BadgeKey>(['pending']));

      expect(screen.getByTestId('search-active')).toHaveTextContent('false');
    });
  });

  /**
   * The filtering session, accumulated in `@/lib/stats/filter-session` and sent
   * as one row instead of 9.48. These assert the real accumulator rather than a
   * spy on it: there is no instrument to prove fired, because there is no
   * instrument.
   */
  describe('filter session accumulation', () => {
    it('takes the arrival source from the ROUTER url, not from window.location', () => {
      // The whole point of this assertion. `unlock.ts` calls
      // `window.history.replaceState` on every /results view to strip licence
      // params, and @remix-run/router resyncs only on popstate — so from that
      // call onward the two disagree permanently, and `arrived_from` would be
      // lost on exactly the sessions that bought an export. Under MemoryRouter
      // window.location.search is empty, so this passes only if the router is
      // the source.
      expect(window.location.search).toBe('');

      renderWithRouter(<AccountListSection {...defaultProps} appliedUrlFilter="pending" />, {
        initialEntries: ['/results?filter=pending&from=landing-unfollowers'],
      });

      const summary = buildFilterSummary();
      expect(summary?.arrivedFrom).toBe('landing-unfollowers');
      // A valid `?filter=` REPLACES the persisted set, so it is exactly one.
      expect(summary?.arrivedWith).toBe(1);
      expect(summary?.toggleCount).toBe(0);
    });

    /**
     * The two halves of one gate, and they only mean anything together. The URL
     * is IDENTICAL in both; the only difference is whether a page above actually
     * applied the parameter.
     *
     * `/results` and `/sample` both render this component and only `/results`
     * calls `useFilterFromUrl`, so reading `?filter=` here reported an applied
     * filter on a page that applies none — and, because a non-zero arrival marks
     * the session `touched`, bought a whole summary row for a visit in which the
     * reader did nothing. That inflates the arrival count and the denominator of
     * every rate read against this event.
     *
     * Neither half is a gate alone: without the control, the null below is
     * equally consistent with the arrival effect having never run at all.
     */
    it('reports no applied filter when the page did not apply one', () => {
      renderWithRouter(<AccountListSection {...defaultProps} />, {
        initialEntries: ['/sample?filter=pending'],
      });

      expect(buildFilterSummary()).toBeNull();
    });

    it('reports the applied filter when the page did apply one — same url', () => {
      renderWithRouter(<AccountListSection {...defaultProps} appliedUrlFilter="pending" />, {
        initialEntries: ['/sample?filter=pending'],
      });

      const summary = buildFilterSummary();
      expect(summary).not.toBeNull();
      expect(summary?.arrivedWith).toBe(1);
    });

    it('falls back to the persisted selection when the url carries no filter', () => {
      show(createMockReturnValue({ filters: new Set<BadgeKey>(['unfollowed', 'pending']) }));

      renderWithRouter(<AccountListSection {...defaultProps} />, {
        initialEntries: ['/results'],
      });

      const summary = buildFilterSummary();
      expect(summary?.arrivedWith).toBe(2);
      expect(summary?.arrivedFrom).toBeNull();
    });

    it('records nothing for an arrival with no filter and no source', () => {
      renderWithRouter(<AccountListSection {...defaultProps} />, {
        initialEntries: ['/results'],
      });

      // Otherwise this event costs one row per visit to /results — more than the
      // per-toggle stream it replaces.
      expect(buildFilterSummary()).toBeNull();
    });

    it('records a choice of a list against the list source, with what it replaced', () => {
      renderWithRouter(<AccountListSection {...defaultProps} />);

      choose('unfollowed');

      const summary = buildFilterSummary();
      expect(summary?.toggleCount).toBe(1);
      expect(summary?.sourceMix).toEqual({ list: 1 });
      expect(summary?.filtersUsed).toEqual({ unfollowed: 1 });
      expect(summary?.maxActive).toBe(1);
    });

    it('records an applied-row removal as a chip disable and does not rank it', () => {
      show(createMockReturnValue({ filters: new Set<BadgeKey>(['unfollowed', 'pending']) }));
      renderWithRouter(<AccountListSection {...defaultProps} />);

      fireEvent.click(
        screen.getByRole('button', {
          name: resultsEN.filters.removeOne.replace('{{label}}', resultsEN.badges.pending),
        })
      );

      const summary = buildFilterSummary();
      expect(summary?.sourceMix).toEqual({ chip: 1 });
      // A disable is counted as a toggle and never as a use: `unfollowed` looked
      // like the most popular filter for months because disables were counted.
      expect(summary?.filtersUsed).toEqual({});
    });

    it('records and emits the moment a filtered list comes back empty', () => {
      const summarySpy = vi.spyOn(analytics, 'filterSessionSummary');
      show(
        createMockReturnValue({
          filters: new Set<BadgeKey>(['pending']),
          filteredIndices: [],
          isFiltering: false,
        })
      );

      renderWithRouter(<AccountListSection {...defaultProps} />);

      expect(buildFilterSummary()?.reachedEmpty).toBe(true);
      // Emitted here rather than only on the way out: the exit that follows a
      // dead end is the one most likely to lose its keepalive request, and it is
      // the 50.1% this plan exists for.
      expect(summarySpy).toHaveBeenCalledWith(
        expect.objectContaining({ reachedEmpty: true }),
        expect.any(Number)
      );
    });

    it('does not claim an empty result while the filter is still resolving', () => {
      show(
        createMockReturnValue({
          filters: new Set<BadgeKey>(['pending']),
          filteredIndices: [],
          isFiltering: true,
        })
      );

      renderWithRouter(<AccountListSection {...defaultProps} />);

      // A list that has not finished filtering is not a dead end. Absence is not
      // zero.
      expect(buildFilterSummary()?.reachedEmpty).toBe(false);
    });
  });
  /**
   * `filter_step` and `filter_anomaly`, through the real component and the
   * real step module, with the filtering hook driven render by render. Every
   * `settle` is one render the hook could really produce, including the stale
   * one right after a click, where `isFiltering` is still false and the list is
   * still the old one.
   */
  describe('filter steps and anomalies', () => {
    const stepRows = (spy: { mock: { calls: unknown[][] } }) =>
      spy.mock.calls.map(([step]) => {
        const s = step as { step: number; combination: string; result?: { count: number } };
        return [s.step, s.combination, s.result?.count];
      });

    const anomalyKinds = (spy: { mock: { calls: unknown[][] } }) =>
      spy.mock.calls.map(([a]) => (a as { kind: string }).kind);

    const mount = (overrides: Record<string, unknown> = {}) => {
      // These start from the reader's own selection, empty unless a test gives one.
      choseEveryone();
      show(createMockReturnValue(overrides));
      const view = renderWithRouter(<AccountListSection {...defaultProps} />);
      const settle = (next: Record<string, unknown>) => {
        show(createMockReturnValue(next));
        view.rerender(<AccountListSection {...defaultProps} />);
      };
      return { ...view, settle };
    };

    it('emits one step per action with the sorted combination and the exact count', () => {
      const stepSpy = vi.spyOn(filterTelemetry, 'step');
      const unfollowed = new Set<BadgeKey>(['unfollowed']);
      const notFollowing = new Set<BadgeKey>(['notFollowingBack']);
      const { settle } = mount();

      choose('unfollowed');
      // The stale render: new selection, old result, isFiltering not yet set.
      settle({ filters: unfollowed, resultKey: resultKeyOf([], '') });
      settle({ filters: unfollowed, isFiltering: true, resultKey: resultKeyOf([], '') });
      settle({ filters: unfollowed, filteredIndices: [0, 1, 2, 3] });

      // A list replaces the one before it (Dashboard F2 fix:
      // prevents 100%-empty `notFollowingBack+unfollowed` intersections); multi-select
      // lives in the FilterChips sheet.
      choose('notFollowingBack');
      settle({ filters: notFollowing, resultKey: resultKeyOf(unfollowed, '') });
      settle({ filters: notFollowing, filteredIndices: [0, 1, 2] });

      // Step 0 was held (nothing applied on arrival) and left with the first click.
      expect(stepRows(stepSpy)).toEqual([
        [0, '', 21],
        [1, 'unfollowed', 4],
        [2, 'notFollowingBack', 3],
      ]);
      // The switch dropped `unfollowed` without a toggle of its own: that disable
      // is on the switching step, never lost.
      const replacedOf = (call: unknown[] | undefined) =>
        (call?.[0] as { replaced?: string } | undefined)?.replaced;
      expect(replacedOf(stepSpy.mock.calls[1])).toBeUndefined();
      expect(replacedOf(stepSpy.mock.calls[2])).toBe('unfollowed');
    });

    it('emits nothing for a visit that never filtered', () => {
      const stepSpy = vi.spyOn(filterTelemetry, 'step');
      const { unmount } = mount();
      unmount();

      expect(stepSpy).not.toHaveBeenCalled();
    });

    it('sends the pending step unresolved when the page hides, and flushes it', () => {
      const stepSpy = vi.spyOn(filterTelemetry, 'step');
      const { settle } = mount();

      choose('unfollowed');
      settle({ filters: new Set<BadgeKey>(['unfollowed']), isFiltering: true, resultKey: null });
      window.dispatchEvent(new Event('pagehide'));

      const last = stepSpy.mock.calls.at(-1)?.[0] as { step: number; result?: unknown };
      expect(last.step).toBe(1);
      expect(last.result).toBeUndefined();
      // Queued, THEN flushed — otherwise it waits in the queue for the next
      // route change, which after a pagehide never comes.
      const flushed = vi.mocked(flushEvents).mock.invocationCallOrder.at(-1) ?? 0;
      const queued = stepSpy.mock.invocationCallOrder.at(-1) ?? Infinity;
      expect(flushed).toBeGreaterThan(queued);
    });

    it('records clear-all as its own step', () => {
      const stepSpy = vi.spyOn(filterTelemetry, 'step');
      const { settle } = mount({ filters: new Set<BadgeKey>(['pending']), filteredIndices: [0] });

      choose('all');
      settle({ filters: new Set<BadgeKey>() });

      const last = stepSpy.mock.calls.at(-1)?.[0] as { action: string; combination: string };
      expect(last).toMatchObject({ action: 'clear_all', source: 'list', combination: '' });
    });

    describe('card_vs_list', () => {
      it('fires when the card count and the resolved list disagree', () => {
        const anomalySpy = vi.spyOn(filterTelemetry, 'anomaly');
        // filterCounts.pending is 1; the list resolved to 2.
        mount({ filters: new Set<BadgeKey>(['pending']), filteredIndices: [0, 1] });

        expect(anomalySpy).toHaveBeenCalledTimes(1);
        expect(anomalySpy.mock.calls[0]?.[0]).toMatchObject({
          kind: 'card_vs_list',
          expected: 1,
          actual: 2,
        });
      });

      it('does not fire while the list is still filtering', () => {
        const anomalySpy = vi.spyOn(filterTelemetry, 'anomaly');
        mount({
          filters: new Set<BadgeKey>(['pending']),
          filteredIndices: [0, 1],
          isFiltering: true,
        });

        expect(anomalySpy).not.toHaveBeenCalled();
      });

      it('does not fire on the stale render, where the list belongs to another selection', () => {
        // The false positive this guard exists for: isFiltering is false and
        // the list on screen is the previous selection's.
        const anomalySpy = vi.spyOn(filterTelemetry, 'anomaly');
        mount({
          filters: new Set<BadgeKey>(['pending']),
          filteredIndices: [0, 1],
          resultKey: resultKeyOf([], ''),
        });

        expect(anomalySpy).not.toHaveBeenCalled();
      });

      it('does not fire before the card counts have loaded', () => {
        const anomalySpy = vi.spyOn(filterTelemetry, 'anomaly');
        mount({
          filters: new Set<BadgeKey>(['pending']),
          filteredIndices: [0, 1],
          filterCounts: {},
        });

        expect(anomalySpy).not.toHaveBeenCalled();
      });

      it('does not fire while a search narrows the list', () => {
        const anomalySpy = vi.spyOn(filterTelemetry, 'anomaly');
        mount({ filters: new Set<BadgeKey>(['pending']), filteredIndices: [0, 1], query: 'ann' });

        expect(anomalySpy).not.toHaveBeenCalled();
      });

      it('fires once per filtering session, however often the state recurs', () => {
        const anomalySpy = vi.spyOn(filterTelemetry, 'anomaly');
        const pending = new Set<BadgeKey>(['pending']);
        const { settle } = mount({ filters: pending, filteredIndices: [0, 1] });

        choose('all');
        settle({ filters: new Set<BadgeKey>() });
        // A second resolved step that disagrees again: the followers card says
        // 15, the list and the prediction both say 42. Only the prediction
        // agrees, so the one kind it could add is the one already on record.
        choose('followers');
        const followers = new Set<BadgeKey>(['followers']);
        settle({ filters: followers, filteredIndices: Array.from({ length: 42 }, (_, i) => i) });

        expect(anomalyKinds(anomalySpy)).toEqual(['card_vs_list']);
      });
    });

    describe('predicted_mismatch', () => {
      it('fires when an enable resolves to a different size than predicted', () => {
        const anomalySpy = vi.spyOn(filterTelemetry, 'anomaly');
        // candidateCounts.unfollowed (4) is the prediction; filterCounts agrees
        // with the list so card_vs_list stays quiet.
        const { settle } = mount();

        choose('unfollowed');
        settle({
          filters: new Set<BadgeKey>(['unfollowed']),
          filteredIndices: [0, 1, 2],
          filterCounts: { ...defaultFilterCounts, unfollowed: 3 },
        });

        expect(anomalySpy.mock.calls[0]?.[0]).toMatchObject({
          kind: 'predicted_mismatch',
          expected: 4,
          actual: 3,
        });
      });

      it('never fires on a disable', () => {
        const anomalySpy = vi.spyOn(filterTelemetry, 'anomaly');
        const { settle } = mount({
          filters: new Set<BadgeKey>(['unfollowed', 'pending']),
          filteredIndices: [0],
          candidateCounts: { ...defaultCandidateCounts, pending: 99 },
        });

        fireEvent.click(
          screen.getByRole('button', {
            name: resultsEN.filters.removeOne.replace('{{label}}', resultsEN.badges.pending),
          })
        );
        settle({ filters: new Set<BadgeKey>(['unfollowed']), filteredIndices: [0, 1, 2, 3] });

        expect(anomalyKinds(anomalySpy)).not.toContain('predicted_mismatch');
      });

      it('never fires with a search query', () => {
        const anomalySpy = vi.spyOn(filterTelemetry, 'anomaly');
        const { settle } = mount({ query: 'ann' });

        choose('unfollowed');
        settle({ filters: new Set<BadgeKey>(['unfollowed']), filteredIndices: [0], query: 'ann' });

        expect(anomalySpy).not.toHaveBeenCalled();
      });
    });

    describe('filter_failed', () => {
      it('fires when the filter threw, and suppresses card_vs_list for that step', () => {
        const anomalySpy = vi.spyOn(filterTelemetry, 'anomaly');
        // The catch renders the whole list (null -> 21) under the filter's
        // label; filterCounts.pending is 1, which would otherwise disagree.
        mount({
          filters: new Set<BadgeKey>(['pending']),
          filteredIndices: null,
          resultFailed: true,
        });

        expect(anomalyKinds(anomalySpy)).toEqual(['filter_failed']);
        expect(anomalySpy.mock.calls[0]?.[0]).toMatchObject({ actual: 21 });
      });
    });
  });

  describe('default list', () => {
    const lastFiltering = () => mockUseAccountFiltering.mock.lastCall![0];

    /** A visit with nothing stored, on the real store, so a choice can be written back. */
    const visit = (overrides: Record<string, unknown> = {}) => {
      show(createMockReturnValue(overrides));
      act(() => useAppStore.setState({ setFilters: realSetFilters }));
      return renderWithRouter(<AccountListSection {...defaultProps} />);
    };

    const openList = ['notFollowingBack'];

    it('opens on not following back and writes nothing to the store', () => {
      visit();

      expect([...lastFiltering().filters]).toEqual(openList);
      expect(lastFiltering().fileHash).toBe(defaultProps.fileHash);
      expect(useAppStore.getState().filters.size).toBe(0);
    });

    it('filters nothing and names no list until the counts are read', () => {
      visit({ countsStatus: 'loading', filterCounts: {} });

      expect(lastFiltering().fileHash).toBeNull();
      expect(lastFiltering().filters.size).toBe(0);
      // Its name may lie in the skeleton, for its height only.
      expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
      expect(screen.queryByRole('navigation')).toBeNull();
      expect(drainFilterSteps()).toEqual([]);
      expect(buildFilterSummary()).toBeNull();
    });

    it('shows the skeleton and nothing to press until the list is known, so step 0 stays ours', () => {
      const stepSpy = vi.spyOn(filterTelemetry, 'step');
      const view = visit({ countsStatus: 'loading', filterCounts: {} });

      expect(screen.getByTestId('results-columns-skeleton')).toBeInTheDocument();
      expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
      expect(screen.queryByRole('navigation')).toBeNull();
      expect(screen.queryByTestId('account-list')).toBeNull();
      expect(hasReaderActed(defaultProps.fileHash)).toBe(false);

      show(
        createMockReturnValue({
          filteredIndices: [0, 1, 2],
          resultKey: resultKeyOf(['notFollowingBack'], ''),
        })
      );
      act(() => useAppStore.setState({ setFilters: realSetFilters }));
      view.rerender(<AccountListSection {...defaultProps} />);
      expect(screen.queryByTestId('results-columns-skeleton')).toBeNull();
      choose('unfollowed');
      view.unmount();

      expect(stepSpy.mock.calls[0]?.[0]).toMatchObject({
        step: 0,
        source: 'default',
        combination: 'notFollowingBack',
      });
    });

    it.each([
      ['chooses everyone', () => choose('all')],
      ['resets the empty list', () => fireEvent.click(screen.getByText('Reset the empty list'))],
      [
        'turns the last filter off',
        () => {
          openFilterSheet();
          fireEvent.click(screen.getByText('Turn the last one off'));
        },
      ],
    ])('shows everyone, not the default again, once the reader %s', (_, press) => {
      visit();

      press();

      expect(lastFiltering().filters.size).toBe(0);
    });

    it('sends the list we opened as step 0 once the reader acts on it', () => {
      const stepSpy = vi.spyOn(filterTelemetry, 'step');
      const view = visit({
        filteredIndices: [0, 1, 2],
        resultKey: resultKeyOf(['notFollowingBack'], ''),
      });

      choose('all');
      view.unmount();

      expect(stepSpy.mock.calls[0]?.[0]).toMatchObject({
        step: 0,
        source: 'default',
        combination: 'notFollowingBack',
      });
      expect(buildFilterSummary()?.arrivedWith ?? 0).toBe(0);
    });

    it('treats a change in the filter sheet as the reader choosing', () => {
      visit();
      openFilterSheet();
      fireEvent.click(screen.getByRole('button', { name: 'Toggle Following' }));
      expect([...lastFiltering().filters]).toEqual(['following']);

      act(() => useAppStore.setState({ filters: new Set<BadgeKey>() }));

      expect(lastFiltering().filters.size).toBe(0);
    });

    it('opens an older saved choice as it was left', () => {
      visit({ filters: new Set<BadgeKey>(['followers']) });

      expect([...lastFiltering().filters]).toEqual(['followers']);
      expect(heading()).toHaveTextContent('15 people follow you');
    });

    it('replaces the selection and clears the search when a list is chosen', () => {
      visit({ filters: new Set<BadgeKey>(['followers', 'close']), query: 'ann' });

      fireEvent.click(listButton(rail(), 'mutuals'));

      expect([...useAppStore.getState().filters]).toEqual(['mutuals']);
      expect(mockSetQuery).toHaveBeenCalledExactlyOnceWith('');
      expect(buildFilterSummary()).toMatchObject({
        toggleCount: 1,
        sourceMix: { list: 1 },
        filtersUsed: { mutuals: 1 },
      });
    });

    it.each([
      ['rail', () => rail()],
      ['sidebar', () => sidebar()],
    ])('does nothing when the open list is pressed again on the %s', (_, nav) => {
      visit({ query: 'ann' });

      fireEvent.click(listButton(nav(), 'notFollowingBack'));

      expect(mockSetQuery).not.toHaveBeenCalled();
      expect(hasReaderActed(defaultProps.fileHash)).toBe(false);
      expect(buildFilterSummary()).toBeNull();
    });

    it('sends the choice of everyone as a clear-all from the list', () => {
      const stepSpy = vi.spyOn(filterTelemetry, 'step');
      const view = visit();

      choose('all');
      view.unmount();

      expect(stepSpy.mock.calls.at(-1)?.[0]).toMatchObject({ action: 'clear_all', source: 'list' });
    });

    it('shows every match of an empty search, and keeps the query', () => {
      const stepSpy = vi.spyOn(filterTelemetry, 'step');
      const view = visit({ query: 'ann', filteredIndices: [], wholeFileMatches: 4 });

      fireEvent.click(screen.getByText('Not following back: 4'));

      expect(lastFiltering().filters.size).toBe(0);
      expect(mockSetQuery).not.toHaveBeenCalled();
      view.unmount();
      expect(stepSpy.mock.calls.at(-1)?.[0]).toMatchObject({
        action: 'clear_all',
        source: 'search_empty',
      });
    });

    it('hands focus to the heading, which is then read from there and not announced as well', () => {
      const view = visit({ query: 'ann', filteredIndices: [], wholeFileMatches: 4 });
      const region = () => heading().closest('[aria-live]');
      expect(region()).toHaveAttribute('aria-live', 'polite');

      fireEvent.click(screen.getByText('Not following back: 4'));

      expect(heading()).toHaveTextContent('21 accounts in this file');
      expect(heading()).toHaveFocus();
      expect(region()).toHaveAttribute('aria-live', 'off');

      // The next list is announced again.
      choose('unfollowed');
      expect(heading()).toHaveTextContent('You unfollowed 4 recently');
      expect(region()).toHaveAttribute('aria-live', 'polite');
      choose('all');
      expect(region()).toHaveAttribute('aria-live', 'polite');
      view.unmount();
    });

    describe('focus after a control that goes with its press', () => {
      const chip = (badge: BadgeKey) =>
        screen.getByRole('button', {
          name: resultsEN.filters.removeOne.replace('{{label}}', resultsEN.badges[badge]),
        });
      const region = () => heading().closest('[aria-live]');
      const press = (button: HTMLElement) => {
        button.focus();
        fireEvent.click(button);
      };

      it('goes to the next chip, and from the last one to the one before', () => {
        const badges = ['notFollowingBack', 'mutuals', 'unfollowed', 'pending'] as const;
        const view = visit({ filters: new Set<BadgeKey>(badges) });
        const [first, second, third, last] = BADGE_ORDER.filter(badge =>
          (badges as readonly BadgeKey[]).includes(badge)
        ) as [BadgeKey, BadgeKey, BadgeKey, BadgeKey];

        press(chip(second));
        expect(chip(third)).toHaveFocus();

        press(chip(last));
        expect(chip(third)).toHaveFocus();
        expect(chip(first)).toBeInTheDocument();
        // The heading has not taken the focus, so it still announces the new list itself.
        expect(region()).toHaveAttribute('aria-live', 'polite');
        view.unmount();
      });

      it('goes to the heading when the row of chips goes', () => {
        const view = visit({ filters: new Set<BadgeKey>(['mutuals', 'unfollowed']) });

        press(chip('mutuals'));

        expect(heading()).toHaveTextContent('You unfollowed 4 recently');
        expect(heading()).toHaveFocus();
        expect(region()).toHaveAttribute('aria-live', 'off');

        choose('mutuals');
        expect(region()).toHaveAttribute('aria-live', 'polite');
        view.unmount();
      });

      it('goes to the heading from "Reset", every time', () => {
        const view = visit({ filteredIndices: [] });
        const reset = () => screen.getByText('Reset the empty list');

        press(reset());
        expect(heading()).toHaveTextContent('21 accounts in this file');
        expect(heading()).toHaveFocus();
        expect(region()).toHaveAttribute('aria-live', 'off');

        // Everyone is open already: a search that finds nothing is reset without a new list.
        press(reset());
        expect(heading()).toHaveFocus();
        view.unmount();
      });
    });

    it('says the whole file is still being searched, and offers nothing without a search', () => {
      const view = visit({ query: 'ann', filteredIndices: [], wholeFilePending: true });
      expect(screen.getByText('Not following back: null')).toBeInTheDocument();
      view.unmount();

      visit();
      expect(screen.queryByText(/^Not following back: /)).toBeNull();
    });

    it('does not call our own list a dead end until the reader has acted', () => {
      const empty = { countsStatus: 'error', filterCounts: {}, filteredIndices: [] };
      const inOurList = { ...empty, resultKey: resultKeyOf(['notFollowingBack'], '') };
      const view = visit(inOurList);
      expect(buildFilterSummary()).toBeNull();

      // The new list is chosen, and the old empty one is still on screen for a render.
      choose('unfollowed');
      view.rerender(<AccountListSection {...defaultProps} />);
      expect(buildFilterSummary()?.reachedEmpty).toBe(false);

      const unfollowed = new Set<BadgeKey>(['unfollowed']);
      show(createMockReturnValue({ ...empty, filters: unfollowed }));
      view.rerender(<AccountListSection {...defaultProps} />);
      expect(buildFilterSummary()?.reachedEmpty).toBe(true);
    });
  });

  describe('the badge the rows leave out', () => {
    const rowsList = () => screen.getByTestId('rows-list');
    const rowsOf = (filters: BadgeKey[], query = '') => resultKeyOf(filters, query);

    it.each<[string, BadgeKey[], string]>([
      ['one list', ['followers'], 'followers'],
      ['everyone', [], 'all'],
      ['two filters', ['followers', 'close'], 'null'],
    ])('is that of the open list only: %s', (_, filters, expected) => {
      choseEveryone();
      renderWithFilters(new Set(filters));

      expect(rowsList()).toHaveTextContent(expected);
    });

    it.each([false, true])('is the same in a search and on the sample: %s', isSample => {
      show(createMockReturnValue({ query: 'ann', filteredIndices: [1] }));
      renderWithRouter(<AccountListSection {...defaultProps} isSample={isSample} />);

      expect(rowsList()).toHaveTextContent('notFollowingBack');
    });

    it('changes with the rows, not before them', () => {
      const view = renderWithFilters(new Set<BadgeKey>(['followers']));

      const next = { filters: new Set<BadgeKey>(['mutuals']) };
      show(
        createMockReturnValue({
          ...next,
          listStatus: 'refreshing',
          resultKey: rowsOf(['followers']),
        })
      );
      view.rerender(<AccountListSection {...defaultProps} />);
      expect(rowsList()).toHaveTextContent('followers');

      show(createMockReturnValue(next));
      view.rerender(<AccountListSection {...defaultProps} />);
      expect(rowsList()).toHaveTextContent('mutuals');
    });
  });

  describe('counts that failed to load', () => {
    const failed = { countsStatus: 'error', filterCounts: {}, filteredIndices: [0, 1, 2] };

    it('keeps the default list, without numbers, and offers to try again', () => {
      const retryCounts = vi.fn();
      show(createMockReturnValue({ ...failed, retryCounts }));
      renderWithRouter(<AccountListSection {...defaultProps} />);

      expect(heading()).toHaveTextContent(/^Not following back$/);
      expect(rail().textContent).not.toMatch(/\d/);
      expect(screen.getByText('Couldn’t load the counts.')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

      expect(retryCounts).toHaveBeenCalledOnce();
    });

    it('keeps the rows on screen while the counts are read again', () => {
      show(createMockReturnValue(failed));
      const view = renderWithRouter(<AccountListSection {...defaultProps} />);
      const rows = screen.getByTestId('account-list');

      show(createMockReturnValue({ ...failed, countsStatus: 'loading' }));
      view.rerender(<AccountListSection {...defaultProps} />);

      expect(screen.getByTestId('account-list')).toBe(rows);
      expect(rows).toHaveTextContent('Accounts (3)');
      expect(mockUseAccountFiltering.mock.lastCall![0].fileHash).toBe(defaultProps.fileHash);
      expect(screen.getByRole('button', { name: 'Try again' })).toHaveAttribute(
        'aria-disabled',
        'true'
      );

      show(createMockReturnValue({ filteredIndices: [0, 1, 2] }));
      view.rerender(<AccountListSection {...defaultProps} />);

      expect(screen.getByTestId('account-list')).toBe(rows);
      expect(heading()).toHaveTextContent('3 don’t follow you back');
      expect(screen.queryByText('Couldn’t load the counts.')).toBeNull();
    });

    it('starts from the skeleton again for another file', () => {
      show(createMockReturnValue(failed));
      const view = renderWithRouter(<AccountListSection {...defaultProps} />);

      show(createMockReturnValue({ ...failed, countsStatus: 'loading' }));
      view.rerender(<AccountListSection {...defaultProps} fileHash="another" />);

      expect(screen.getByTestId('results-columns-skeleton')).toBeInTheDocument();
    });
  });

  describe('the sheets', () => {
    const openLists = () => {
      const opener = within(rail()).getByRole('button', { name: 'All lists' });
      fireEvent.click(opener);
      return { opener, sheet: screen.getByRole('dialog', { name: 'Choose a list' }) };
    };
    const filterSheet = () => screen.getByRole('dialog', { name: resultsEN.filters.title });

    it('chooses a list from "All lists" and closes', async () => {
      renderWithRouter(<AccountListSection {...defaultProps} />);
      const { opener, sheet } = openLists();
      expect(opener).toHaveAttribute('aria-expanded', 'true');

      fireEvent.click(listButton(sheet, 'mutuals'));

      expect([...mockSetFilters.mock.lastCall![0]]).toEqual(['mutuals']);
      expect(screen.queryByRole('dialog')).toBeNull();
      await waitFor(() => expect(opener).toHaveFocus());
    });

    it('goes on to the filter sheet with the open list on, and back to "All lists"', async () => {
      renderWithRouter(<AccountListSection {...defaultProps} />);
      const { opener, sheet } = openLists();

      fireEvent.click(within(sheet).getByRole('button', { name: 'Combine filters' }));

      expect(filterSheet()).toHaveTextContent('Active filters: 1');
      await waitFor(() => expect(filterSheet()).toContainElement(document.activeElement as never));
      fireEvent.keyDown(filterSheet(), { key: 'Escape' });
      await waitFor(() => expect(opener).toHaveFocus());
    });

    it('returns to the sidebar when the filter sheet was opened there', async () => {
      renderWithRouter(<AccountListSection {...defaultProps} />);
      openFilterSheet();

      fireEvent.keyDown(filterSheet(), { key: 'Escape' });

      await waitFor(() =>
        expect(within(sidebar()).getByRole('button', { name: 'Combine filters' })).toHaveFocus()
      );
    });
  });

  it('shows no actions or switch on /sample', () => {
    renderWithRouter(<AccountListSection {...defaultProps} isSample />);

    expect(heading()).toHaveTextContent('3 don’t follow you back');
    expect(screen.queryByText(/cleanup/i)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Export' })).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
  });

  describe('loading states', () => {
    it('announces the first heading as one change in a region that was there with the skeleton', async () => {
      show(createMockReturnValue({ countsStatus: 'loading', filterCounts: {} }));
      const { container, rerender } = renderWithRouter(<AccountListSection {...defaultProps} />);
      const regions = () => container.querySelectorAll('[aria-live]');
      expect(regions()).toHaveLength(1);
      const region = regions()[0]!;
      expect(region).toHaveAttribute('aria-live', 'polite');
      // Atomic would re-read the whole heading on every keystroke of a search.
      expect(region).not.toHaveAttribute('aria-atomic');
      expect(region).toHaveTextContent(/^$/);

      show(createMockReturnValue());
      rerender(<AccountListSection {...defaultProps} />);

      expect(regions()[0]).toBe(region);
      expect(region).toHaveTextContent(/^3 don’t follow you back$/);
      // The others are for the matches of a search and the undated rows of a sort, silent without one.
      expect(regions()).toHaveLength(3);
      expect(regions()[1]).toBeEmptyDOMElement();
      expect(regions()[2]).toBeEmptyDOMElement();

      // Later renders with the same answer change nothing in it, so nothing is said again.
      const changes: MutationRecord[] = [];
      const observer = new MutationObserver(records => changes.push(...records));
      observer.observe(region, { childList: true, characterData: true, subtree: true });
      show(createMockReturnValue({ filteredIndices: [0, 1, 2] }));
      rerender(<AccountListSection {...defaultProps} />);
      await act(async () => {});
      observer.disconnect();
      expect(changes).toEqual([]);
    });

    it('should show boxes and no zeros before counts are read', () => {
      show(createMockReturnValue({ countsStatus: 'loading', filterCounts: {} }));
      const { container } = renderThemedRouted(<AccountListSection {...defaultProps} />);

      expect(screen.getByTestId('results-columns-skeleton')).toBeInTheDocument();
      expect(container.textContent).not.toMatch(/\d/);
    });

    it('should not render caveats before the caveat read completes', () => {
      mockUseUploadCaveats.mockReturnValue(
        caveats({ truncatedRelationshipFile: 'followers', isRead: false })
      );
      const { unmount } = renderThemedRouted(<AccountListSection {...defaultProps} />);
      expect(screen.queryByText(resultsEN.caveat.truncated.followers.title)).toBeNull();
      unmount();

      mockUseUploadCaveats.mockReturnValue(
        caveats({ truncatedRelationshipFile: 'followers', isRead: true })
      );
      renderThemedRouted(<AccountListSection {...defaultProps} />);
      expect(screen.getByText(resultsEN.caveat.truncated.followers.title)).toBeInTheDocument();
    });

    it('should already say the answer while the rows are loading', () => {
      show(createMockReturnValue({ listStatus: 'loading' }));
      renderThemedRouted(<AccountListSection {...defaultProps} />);

      expect(heading()).toHaveTextContent('3 don’t follow you back');
    });

    it('should keep the last combination whole while the next one is computed', () => {
      const two = new Set<BadgeKey>(['following', 'close']);
      const three = new Set<BadgeKey>(['following', 'close', 'mutuals']);
      show(createMockReturnValue({ filters: three, filteredIndices: [1, 2, 3] }));
      const view = renderWithRouter(<AccountListSection {...defaultProps} />);
      expect(heading()).toHaveTextContent('3 filters');
      expect(screen.getByText('3 accounts')).toBeInTheDocument();

      show(
        createMockReturnValue({
          filters: two,
          filteredIndices: [1, 2, 3],
          listStatus: 'refreshing',
          resultKey: resultKeyOf(three, ''),
        })
      );
      view.rerender(<AccountListSection {...defaultProps} />);
      expect(heading()).toHaveTextContent('3 filters');
      expect(screen.getByText('3 accounts')).toBeInTheDocument();

      show(createMockReturnValue({ filters: two, filteredIndices: [1, 2, 3, 4, 5] }));
      view.rerender(<AccountListSection {...defaultProps} />);
      expect(heading()).toHaveTextContent('2 filters');
      expect(screen.getByText('5 accounts')).toBeInTheDocument();
    });

    it('should give a combination no count when the list is in error', () => {
      show(
        createMockReturnValue({
          filters: new Set<BadgeKey>(['following', 'mutuals']),
          listStatus: 'error',
        })
      );
      renderThemedRouted(<AccountListSection {...defaultProps} />);

      expect(heading()).toHaveTextContent('2 filters');
      expect(screen.queryByText(/\d accounts/)).toBeNull();
    });

    it('should hold the skeleton until the caveats are read', () => {
      mockUseUploadCaveats.mockReturnValue(caveats({ isRead: false }));
      renderThemedRouted(<AccountListSection {...defaultProps} />);

      expect(screen.getByTestId('results-columns-skeleton')).toBeInTheDocument();
      expect(screen.queryByTestId('account-list')).toBeNull();
    });
  });
});
