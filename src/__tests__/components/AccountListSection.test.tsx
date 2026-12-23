import { vi, beforeEach } from 'vitest';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { act, render, screen, fireEvent, within } from '@tests/utils/testUtils';
import { renderWithRouter } from '@/__tests__/test-utils';
import resultsEN from '@/locales/en/results.json';
import { createI18nMock } from '@/__tests__/utils/mockI18n';

vi.mock('react-i18next', () => createI18nMock(resultsEN));

import { AccountListSection } from '@/components/AccountListSection';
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
    </div>
  ),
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
    initialReady,
  }: {
    accountIndices: number[] | null;
    accountCount: number;
    activeFilter?: { label: string };
    searchActive?: boolean;
    dateZones?: Record<string, string> | null;
    initialReady?: boolean;
  }) => {
    const count = accountIndices === null ? accountCount : accountIndices.length;
    return (
      <div data-testid="account-list">
        <p>Accounts ({count})</p>
        <p data-testid="active-filter-label">{activeFilter ? activeFilter.label : 'undefined'}</p>
        <p data-testid="search-active">{String(searchActive)}</p>
        <p data-testid="date-zones">{JSON.stringify(dateZones)}</p>
        <p data-testid="initial-ready">{String(initialReady)}</p>
        {accountIndices !== null && accountIndices.length === 0 && (
          <p>No accounts match your filters</p>
        )}
      </div>
    );
  },
}));

// The real StatCard is a <button> whose click is the only path into
// handleStatCardClick. A mock that renders a bare <div> makes that path
// unreachable, so the mock keeps its testid and gains the button — enough to
// exercise the wiring, not enough to restate StatCard's own markup.
vi.mock('@/components/StatCard', () => ({
  StatCard: ({
    label,
    value,
    status,
    badgeType,
    onClick,
    disabled,
  }: {
    label: string;
    value: number | null;
    status?: string;
    badgeType?: BadgeKey;
    onClick: (type: BadgeKey) => void;
    disabled?: boolean;
  }) => (
    <div data-testid={`stat-card-${badgeType}`} data-status={status}>
      <button onClick={() => badgeType && onClick(badgeType)} disabled={!badgeType || disabled}>
        {label}: {value}
      </button>
    </div>
  ),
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

  /** The sheet trigger on arrival, where the one filter applied is the default list. */
  const defaultTrigger = resultsEN.filters.openSheetWithCount.replace('{{count}}', '1');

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
      expect(screen.getByTestId('stat-card-notFollowingBack')).toHaveTextContent('3');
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

    expect(screen.getByText(resultsEN.header.title)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(resultsEN.search.placeholder)).toBeInTheDocument();
    expect(screen.getByText(defaultTrigger)).toBeInTheDocument();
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
    fireEvent.click(screen.getByText(defaultTrigger));

    const dialog = screen.getByRole('dialog');
    const labelledBy = dialog.getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();

    const titleNode = document.getElementById(labelledBy as string);
    expect(titleNode).toHaveTextContent(resultsEN.filters.title);
    expect(titleNode?.className).not.toContain('sr-only');
  });

  /**
   * The stat cards mutate the same filter Set as the chips and, until this test,
   * recorded nothing: 2 377 mutations across 990 sessions were invisible. The
   * assertion is on the source — a toggle without one is the blind spot
   * returning. It moved from the per-toggle event's fourth argument to
   * `source_mix` on the session summary when that event's series ended.
   */
  it('should record a stat card click against the stat_card source', () => {
    renderWithRouter(<AccountListSection {...defaultProps} />);

    fireEvent.click(within(screen.getByTestId('stat-card-unfollowed')).getByRole('button'));

    expect(buildFilterSummary()?.sourceMix).toEqual({ stat_card: 1 });
    expect(buildFilterSummary()?.filtersUsed).toEqual({ unfollowed: 1 });
  });

  it('records the toggle as a disable when the card is already active', () => {
    show(createMockReturnValue({ filters: new Set<BadgeKey>(['unfollowed']) }));
    renderWithRouter(<AccountListSection {...defaultProps} />);

    fireEvent.click(within(screen.getByTestId('stat-card-unfollowed')).getByRole('button'));

    const summary = buildFilterSummary();
    expect(summary?.sourceMix).toEqual({ stat_card: 1 });
    expect(summary?.toggleCount).toBe(1);
    // A disable never enters the ranking, whatever surface produced it.
    expect(summary?.filtersUsed).toEqual({});
  });

  /**
   * `filter_clear_all` has exactly one call site in the shipped surface, and it
   * is this one. Before this task the only emitter lived on FilterChips' Reset
   * button, which called `onFiltersChange` and never reached this function —
   * so the button and the emitter were deleted together and the emit rewritten
   * here. Half of that change in either direction silently doubles the series
   * or silences it, and no gate outside this test would see it.
   */
  it('should emit exactly one filter_clear_all when the applied row is reset', () => {
    show(createMockReturnValue({ filters: new Set<BadgeKey>(['unfollowed', 'pending']) }));
    const filterClearAll = vi.spyOn(analytics, 'filterClearAll');
    renderWithRouter(<AccountListSection {...defaultProps} />);

    fireEvent.click(screen.getByText(resultsEN.filters.reset));

    expect(filterClearAll).toHaveBeenCalledTimes(1);
    expect(filterClearAll).toHaveBeenCalledWith(2);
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
    // The applied row is a chip surface, not a card one: the removal must not
    // land in the stat_card bucket.
    expect(summary?.sourceMix).not.toHaveProperty('stat_card');
  });

  it('should count the applied filters on the sheet trigger', () => {
    show(createMockReturnValue({ filters: new Set<BadgeKey>(['unfollowed', 'pending']) }));
    renderWithRouter(<AccountListSection {...defaultProps} />);

    expect(
      screen.getByText(resultsEN.filters.openSheetWithCount.replace('{{count}}', '2'))
    ).toBeInTheDocument();
  });

  it('should name the trigger without a count when nothing is applied', () => {
    choseEveryone();
    renderWithRouter(<AccountListSection {...defaultProps} />);

    expect(screen.getByText(resultsEN.filters.openSheet)).toBeInTheDocument();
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
    fireEvent.click(screen.getByText(defaultTrigger));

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
    fireEvent.click(screen.getByText(defaultTrigger));

    expect(screen.getByTestId('candidate-followers')).toHaveTextContent('null');
  });

  it('should render stat cards with correct values', () => {
    renderWithRouter(<AccountListSection {...defaultProps} />);

    expect(screen.getByTestId('stat-card-followers')).toHaveTextContent(
      `${resultsEN.stats.followers}: 15`
    );
    expect(screen.getByTestId('stat-card-following')).toHaveTextContent(
      `${resultsEN.stats.following}: 10`
    );
    expect(screen.getByTestId('stat-card-unfollowed')).toHaveTextContent(
      `${resultsEN.stats.unfollowed}: 4`
    );
    expect(screen.getByTestId('stat-card-notFollowingBack')).toHaveTextContent(
      `${resultsEN.stats.notFollowing}: 3`
    );
  });

  it('should display filename and total count', () => {
    renderWithRouter(<AccountListSection {...defaultProps} />);

    // File info is displayed with filename and count (may be in separate elements)
    const container = screen.getByText(resultsEN.header.title).closest('div');
    expect(container).toBeInTheDocument();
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

    // Applied state is on the page now, named, rather than a count inside the
    // option space — which is the whole point of splitting the surface.
    expect(screen.getByText(resultsEN.badges.following)).toBeInTheDocument();
    expect(screen.getByText(resultsEN.badges.followers)).toBeInTheDocument();
  });

  // The sheet is opened here deliberately, and only for the wiring: this is the
  // one assertion that the trigger actually mounts FilterChips and that its
  // `onFiltersChange` reaches `setFilters`. Without it a broken `asChild`
  // trigger ships green. Everything ABOUT the option space — group headings,
  // disabled options, contextual counts, the null branch — is asserted in
  // FilterChips.test.tsx against the real component, because the stub this file
  // installs cannot answer any of it.
  it('should handle filter changes from FilterChips', () => {
    renderWithRouter(<AccountListSection {...defaultProps} />);

    fireEvent.click(screen.getByText(defaultTrigger));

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

  it('should handle sort order toggle', () => {
    const filteredIndices = [0, 1, 2, 3, 4];

    show(
      createMockReturnValue({
        filteredIndices,
      })
    );

    renderWithRouter(<AccountListSection {...defaultProps} />);

    const sortButton = screen.getByTitle('Sort Z›A');
    expect(sortButton).toBeInTheDocument();

    fireEvent.click(sortButton);

    // After click, should show "Sort A›Z"
    expect(screen.getByTitle('Sort A›Z')).toBeInTheDocument();
  });

  it('should call useAccountFiltering with correct options', () => {
    renderWithRouter(<AccountListSection {...defaultProps} />);

    expect(mockUseAccountFiltering).toHaveBeenCalledWith({
      fileHash: 'test-hash-123',
      accountCount: 21,
      filters: new Set(['notFollowingBack']),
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

    expect(screen.getByTestId('stat-card-followers')).toHaveTextContent(
      `${resultsEN.stats.followers}: 0`
    );
    expect(screen.getByTestId('stat-card-following')).toHaveTextContent(
      `${resultsEN.stats.following}: 0`
    );
  });

  describe('promo order', () => {
    const withAdEnv = (fn: () => void) => {
      vi.stubEnv('VITE_ADSENSE_CLIENT', 'ca-pub-test');
      vi.stubEnv('VITE_ADSENSE_SLOT_RESULTS', '111');
      try {
        fn();
      } finally {
        vi.unstubAllEnvs();
      }
    };

    it('puts the ad above the list and the feedback prompt below it', () => {
      withAdEnv(() => {
        const { container } = renderThemedRouted(
          <AccountListSection fileHash="abc" accountCount={100} filename="d.zip" />
        );

        const ad = container.querySelector('[data-ad-name="results"]') as HTMLElement;
        const feedback = container.querySelector('[data-testid="feedback-prompt"]') as HTMLElement;
        const list = container.querySelector('[data-testid="account-list"]') as HTMLElement;
        expect(ad).not.toBeNull();
        expect(feedback).not.toBeNull();
        expect(container.querySelector('[data-testid="inline-donation-card"]')).toBeNull();

        // Ad before the list...
        expect(ad.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        // ...and the ask only after the visitor has their data.
        expect(
          list.compareDocumentPosition(feedback) & Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
      });
    });

    // The single-column order is carried by the DOM, not by `order-*` utilities:
    // it is the order a screen reader announces, and the only one jsdom can see.
    // The desktop hoist above both columns is the exception, and it is spelled
    // out as such — one `lg:` class rather than a mobile/desktop pair.
    it('sits between the filters and the list on mobile, hoisted above both only on desktop', () => {
      withAdEnv(() => {
        const { container } = renderThemedRouted(
          <AccountListSection fileHash="abc" accountCount={100} filename="d.zip" />
        );

        // The option space is portalled into a sheet, so it is no longer a node
        // in this column. The trigger is, and it is what the reader sees here.
        const filters = screen.getByText(defaultTrigger);
        const ad = container.querySelector('[data-ad-name="results"]') as HTMLElement;
        const list = container.querySelector('[data-testid="account-list"]') as HTMLElement;

        expect(filters.compareDocumentPosition(ad) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(ad.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

        // The grid item is the unit's wrapper since v1.8 · 06, which carries
        // the Remove ads link under it; the placement classes moved with it.
        const item = ad.closest('[data-pro-hide]') as HTMLElement;
        expect(item.className).toContain('lg:order-first');
        // No mobile-order override may survive, or it would silently reinstate
        // the old position while the DOM assertions above stayed green.
        expect(item.className).not.toMatch(/(^|\s)order-\d/);
        expect(ad.className).not.toMatch(/(^|\s)(lg:)?order-/);
      });
    });

    // The tail unit below the list was removed on 2026-12-03: $0.72 over 30 days, 1.2% of all
    // AdSense earnings, mostly 320x50 and 728x90 strips. An env var left behind in a build
    // must not bring it back.
    it('renders only the Results unit, never a tail unit below the list', () => {
      vi.stubEnv('VITE_ADSENSE_CLIENT', 'ca-pub-test');
      vi.stubEnv('VITE_ADSENSE_SLOT_RESULTS', '222');
      vi.stubEnv('VITE_ADSENSE_SLOT_RESULTS_END', '333');
      try {
        const { container } = renderThemedRouted(
          <AccountListSection fileHash="abc" accountCount={100} filename="d.zip" />
        );

        const names = [...container.querySelectorAll('[data-ad-name]')].map(el =>
          el.getAttribute('data-ad-name')
        );
        expect(names).toEqual(['results']);
      } finally {
        vi.unstubAllEnvs();
      }
    });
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
      expect(sticky.querySelector('button[aria-pressed]')).not.toBeNull();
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
     *   container py-3       12 + 12                      = 24
     *   input     py-3.5     14 + 14                      = 28
     *   input     text-base  line-height 1.5rem           = 24
     *   input     border     1 + 1                        =  2
     *                                                      ---
     *                                                       78
     *
     * That this number cannot be verified anywhere in the repository is the
     * argument against depending on it: it exists to make the rule checkable,
     * not to be trusted as a measurement of the rendered box.
     */
    const SEARCH_BAR_HEIGHT_PX = 78;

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

      const card = screen.getByText(defaultTrigger).closest('.bg-card') as HTMLElement | null;
      expect(card, 'ABSENT: no filter card around the sheet trigger').not.toBeNull();

      const floor = barTop! + SEARCH_BAR_HEIGHT_PX;
      for (const breakpoint of stickyAt(card!)) {
        const cardTop = topOffsetPx(card!, breakpoint);
        expect(cardTop, `sticky at "${breakpoint}" with no top offset to check`).not.toBeNull();
        // Under this floor the card is pinned inside the bar's stuck box and
        // paints beneath it whatever the DOM order: the bar carries `z-10`, and
        // a positioned element with `z-index: auto` paints at an earlier step.
        expect(cardTop!).toBeGreaterThanOrEqual(floor);
      }
    });
  });

  describe('sort toggle contrast', () => {
    // Descending fills the toggle with --primary. A literal white glyph on it
    // measures 3.95:1 in light and 3.30:1 in dark — below AA, and below the 3:1
    // graphics allowance in dark once the /90 hover is taken into account.
    const sortToggle = (container: HTMLElement) =>
      container.querySelector('button[aria-pressed]') as HTMLElement;

    it('drives the descending state from the token, not a literal colour', () => {
      const { container } = renderThemedRouted(
        <AccountListSection fileHash="abc" accountCount={100} filename="d.zip" />
      );

      const toggle = sortToggle(container);
      expect(toggle).toHaveAttribute('aria-pressed', 'false');

      fireEvent.click(toggle);

      expect(toggle).toHaveAttribute('aria-pressed', 'true');
      expect(toggle).toHaveClass('bg-primary', 'text-primary-foreground');
      expect(toggle.className).not.toMatch(/\btext-white\b/);
    });
  });
  /**
   * Task 5. `header.showing` reports a subset without saying which filter
   * produced it. The name has to be in the rendered text rather than in an
   * announcement: the line is wrapped in `aria-live`, live regions announce
   * changes, and initial content is not a change — so a reader arriving with a
   * filter already on from localStorage is told nothing by the live region.
   */
  describe('state line', () => {
    /**
     * Expectations are built from the bundle and matched whole.
     *
     * A bare /Recently unfollowed/ would also match the applied-filters chip
     * Task 4 renders from the same label, so it would pass with no state line
     * at all — the one thing this task adds. It would also throw on multiple
     * matches rather than assert anything.
     */
    const filled = (template: string, vars: Record<string, string>) =>
      Object.entries(vars).reduce((acc, [k, v]) => acc.replace(`{{${k}}}`, v), template);

    it('should name the filter when exactly one is applied', async () => {
      renderWithFilters(new Set<BadgeKey>(['unfollowed']));

      expect(
        await screen.findByText(
          filled(resultsEN.header.showingOne, {
            filtered: '21',
            total: '21',
            filterName: resultsEN.badges.unfollowed,
          })
        )
      ).toBeInTheDocument();
    });

    it('should count the filters when several are applied', async () => {
      renderWithFilters(new Set<BadgeKey>(['unfollowed', 'pending']));

      // Naming one of several would point the reader at a filter that is not
      // necessarily the one that emptied the list — under Task 2's semantics
      // the narrowing constraint is a group, not a badge.
      expect(
        await screen.findByText(
          filled(resultsEN.header.showingMany, { filtered: '21', total: '21', count: '2' })
        )
      ).toBeInTheDocument();
    });

    it('should not render a dangling separator when nothing is applied', async () => {
      choseEveryone();
      renderWithFilters(new Set<BadgeKey>());

      expect(
        await screen.findByText(filled(resultsEN.header.showingAll, { total: '21' }))
      ).toBeInTheDocument();
      expect(screen.queryByText(/—\s*$/)).not.toBeInTheDocument();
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

    it('records a stat card toggle against the stat_card source', () => {
      renderWithRouter(<AccountListSection {...defaultProps} />);

      fireEvent.click(within(screen.getByTestId('stat-card-unfollowed')).getByRole('button'));

      const summary = buildFilterSummary();
      expect(summary?.toggleCount).toBe(1);
      expect(summary?.sourceMix).toEqual({ stat_card: 1 });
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

    const clickCard = (badge: BadgeKey) =>
      fireEvent.click(within(screen.getByTestId(`stat-card-${badge}`)).getByRole('button'));

    it('emits one step per action with the sorted combination and the exact count', () => {
      const stepSpy = vi.spyOn(filterTelemetry, 'step');
      const unfollowed = new Set<BadgeKey>(['unfollowed']);
      const notFollowing = new Set<BadgeKey>(['notFollowingBack']);
      const { settle } = mount();

      clickCard('unfollowed');
      // The stale render: new selection, old result, isFiltering not yet set.
      settle({ filters: unfollowed, resultKey: resultKeyOf([], '') });
      settle({ filters: unfollowed, isFiltering: true, resultKey: resultKeyOf([], '') });
      settle({ filters: unfollowed, filteredIndices: [0, 1, 2, 3] });

      // StatCard clicks switch exclusively to the clicked badge (Dashboard F2 fix:
      // prevents 100%-empty `notFollowingBack+unfollowed` intersections); multi-select
      // lives in the FilterChips sheet.
      clickCard('notFollowingBack');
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

      clickCard('unfollowed');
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

      fireEvent.click(screen.getByRole('button', { name: resultsEN.filters.reset }));
      settle({ filters: new Set<BadgeKey>() });

      const last = stepSpy.mock.calls.at(-1)?.[0] as { action: string; combination: string };
      expect(last).toMatchObject({ action: 'clear_all', combination: '' });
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

        fireEvent.click(
          screen.getByRole('button', {
            name: resultsEN.filters.removeOne.replace('{{label}}', resultsEN.badges.pending),
          })
        );
        settle({ filters: new Set<BadgeKey>() });
        // A second resolved step that disagrees again: the followers card says
        // 15, the list and the prediction both say 42. Only the prediction
        // agrees, so the one kind it could add is the one already on record.
        clickCard('followers');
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

        clickCard('unfollowed');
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

        clickCard('unfollowed');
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
      expect(screen.queryByText(resultsEN.badges.notFollowingBack)).not.toBeInTheDocument();
      expect(drainFilterSteps()).toEqual([]);
      expect(buildFilterSummary()).toBeNull();
    });

    it('takes no card press before the list is known, so step 0 stays ours', () => {
      const stepSpy = vi.spyOn(filterTelemetry, 'step');
      const view = visit({ countsStatus: 'loading', filterCounts: {} });
      const card = () => within(screen.getByTestId('stat-card-unfollowed')).getByRole('button');

      expect(card()).toBeDisabled();
      fireEvent.click(card());

      expect(drainFilterSteps()).toEqual([]);
      expect(buildFilterSummary()).toBeNull();
      expect(useAppStore.getState().filters.size).toBe(0);
      expect(hasReaderActed(defaultProps.fileHash)).toBe(false);

      show(
        createMockReturnValue({
          filteredIndices: [0, 1, 2],
          resultKey: resultKeyOf(['notFollowingBack'], ''),
        })
      );
      act(() => useAppStore.setState({ setFilters: realSetFilters }));
      view.rerender(<AccountListSection {...defaultProps} />);
      fireEvent.click(card());
      view.unmount();

      expect(stepSpy.mock.calls[0]?.[0]).toMatchObject({
        step: 0,
        source: 'default',
        combination: 'notFollowingBack',
      });
    });

    it('shows everyone once the reader resets the default, instead of snapping back', () => {
      visit();

      fireEvent.click(screen.getByRole('button', { name: resultsEN.filters.reset }));

      expect(lastFiltering().filters.size).toBe(0);
    });

    it('sends the list we opened as step 0 once the reader acts on it', () => {
      const stepSpy = vi.spyOn(filterTelemetry, 'step');
      const view = visit({
        filteredIndices: [0, 1, 2],
        resultKey: resultKeyOf(['notFollowingBack'], ''),
      });

      fireEvent.click(
        screen.getByRole('button', {
          name: resultsEN.filters.removeOne.replace('{{label}}', resultsEN.badges.notFollowingBack),
        })
      );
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
      fireEvent.click(screen.getByRole('button', { name: /filter/i, expanded: false }));
      fireEvent.click(screen.getByRole('button', { name: 'Toggle Following' }));
      expect([...lastFiltering().filters]).toEqual(['following']);

      act(() => useAppStore.setState({ filters: new Set<BadgeKey>() }));

      expect(lastFiltering().filters.size).toBe(0);
    });
  });

  describe('loading states', () => {
    it('should show four value skeletons and no zeros before counts are read', () => {
      show(createMockReturnValue({ countsStatus: 'loading', filterCounts: {} }));
      renderThemedRouted(<AccountListSection {...defaultProps} />);

      const cards = screen.getAllByTestId(/^stat-card-/);
      expect(cards).toHaveLength(4);
      for (const card of cards) {
        expect(card).toHaveAttribute('data-status', 'loading');
        expect(card.textContent).not.toMatch(/\d/);
      }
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

    it('should show a count-line skeleton while the list is loading', () => {
      show(createMockReturnValue({ listStatus: 'loading' }));
      const { container } = renderThemedRouted(<AccountListSection {...defaultProps} />);

      expect(screen.getByTestId('count-line-skeleton')).toBeInTheDocument();
      expect(container.querySelector('[aria-live="polite"]')?.textContent ?? '').toBe('');
    });

    it('should keep the previous count line while refreshing', () => {
      const filters = new Set<BadgeKey>(['following']);
      show(createMockReturnValue({ filters, filteredIndices: [1, 2, 3] }));
      const { rerender } = renderThemedRouted(<AccountListSection {...defaultProps} />);
      const live = () => document.querySelector('[aria-live="polite"]')?.textContent;
      const before = live();
      expect(before).toMatch(/3/);

      show(
        createMockReturnValue({
          filters: new Set<BadgeKey>(['following', 'mutuals']),
          filteredIndices: [1, 2, 3],
          listStatus: 'refreshing',
        })
      );
      rerender(
        <MemoryRouter>
          <AccountListSection {...defaultProps} />
        </MemoryRouter>
      );

      expect(screen.queryByTestId('count-line-skeleton')).toBeNull();
      expect(live()).toBe(before);
    });

    it('should show a dash, not a running skeleton, when the list is in error', () => {
      show(
        createMockReturnValue({ filters: new Set<BadgeKey>(['following']), listStatus: 'error' })
      );
      const { container } = renderThemedRouted(<AccountListSection {...defaultProps} />);

      expect(screen.queryByTestId('count-line-skeleton')).toBeNull();
      expect(container.querySelector('[aria-live="polite"]')?.textContent).toBe('—');
    });

    it('should tell the list when counts and caveats are not read yet', () => {
      mockUseUploadCaveats.mockReturnValue(caveats({ isRead: false }));
      renderThemedRouted(<AccountListSection {...defaultProps} />);

      expect(screen.getByTestId('initial-ready')).toHaveTextContent('false');
    });
  });
});
