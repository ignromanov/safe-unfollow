import { AccountList, type AccountListProps } from '@/components/AccountList';
import { useAccountDataSource } from '@/hooks/useAccountDataSource';
import resultsEN from '@/locales/en/results.json';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { act, render, screen } from '@testing-library/react';

// The data-source mock below is the one the empty branch needs: the hook reads
// IndexedDB, which jsdom does not provide. The icons and the copy run real,
// because the empty branch is what is under test and it renders none of them.
//
// i18n comes from the GLOBAL mock (`vitest.setup.ts:5`), deliberately, and not
// from `createI18nMock`: the global one replaces every occurrence of a token and
// understands `{{count, number}}`, which is what production i18next does. The
// opt-in mock replaces the first occurrence only, so an assertion written
// against it can pass while the live page renders a raw `{{…}}`.
vi.mock('@/hooks/useAccountDataSource', () => ({
  useAccountDataSource: vi.fn(() => ({
    getAccount: vi.fn(),
  })),
}));

// The virtualizer is stubbed for the follow-date tests at the foot of this file:
// jsdom has no layout, so the real one renders no rows. The empty-state tests
// return before any row, so the stub changes nothing for them.
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: () => ({
    getTotalSize: () => 92,
    getVirtualItems: () => [{ key: '0', index: 0, start: 0, size: 92 }],
    measure: () => {},
    measureElement: () => {},
  }),
}));

/**
 * Task 5. "No accounts match" invites the reading that the tool is broken. The
 * empty list has to say which filter produced it and offer removing it, in that
 * order — and it must not speak for an export it has not read.
 */
describe('empty state', () => {
  type ActiveFilter = { label: string };

  const emptyList = (activeFilter?: ActiveFilter, searchActive = false) => (
    <AccountList
      fileHash="h"
      accountCount={100}
      accountIndices={[]}
      hasLoadedData
      isLoading={false}
      dateZones={null}
      activeFilter={activeFilter}
      searchActive={searchActive}
      onClearFilters={vi.fn()}
    />
  );

  const applied: ActiveFilter = { label: resultsEN.badges.pending };

  it('should name the filter that emptied the list', () => {
    render(emptyList(applied));

    expect(
      screen.getByText(
        resultsEN.empty.filteredTitle.replace('{{filterName}}', resultsEN.badges.pending)
      )
    ).toBeInTheDocument();
  });

  it('should offer one tap out of the filter', async () => {
    const onClearFilters = vi.fn();
    render(
      <AccountList
        fileHash="h"
        accountCount={100}
        accountIndices={[]}
        hasLoadedData
        isLoading={false}
        dateZones={null}
        activeFilter={applied}
        searchActive={false}
        onClearFilters={onClearFilters}
      />
    );

    await userEvent.click(
      screen.getByRole('button', {
        name: resultsEN.filters.removeOne.replace('{{label}}', resultsEN.badges.pending),
      })
    );

    expect(onClearFilters).toHaveBeenCalledTimes(1);
  });

  /**
   * Control, green before this task and after it.
   *
   * Not a copy nicety: the button is wired to `handleClearFilters`, which does
   * `setFilters(new Set())` AND `setQuery('')`. "Remove Pending request filter"
   * is a false description of what the tap does whenever a search is active,
   * because it also empties the search box. A `toHaveBeenCalledTimes(1)`
   * assertion cannot see that difference; the label is the only thing that can.
   */
  it('should not promise to remove only the filter when a search is also active', () => {
    render(emptyList(applied, true));

    expect(screen.getByRole('button', { name: resultsEN.empty.resetFilters })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: resultsEN.filters.removeOne.replace('{{label}}', resultsEN.badges.pending),
      })
    ).not.toBeInTheDocument();
  });

  /**
   * The empty state may name the filter and nothing else.
   *
   * A count of 0 cannot say whether the badge's file was in the download:
   * `storeAllAccounts` seeds an entry for every badge in `ALL_BADGES` with
   * `count: 0` and writes them unconditionally (`indexeddb-service.ts:194-254`),
   * so `getBadgeStats` returns 0 both for "the file was absent" and for "the
   * file was there and you have none". Measured, not inferred: it returns all
   * 11 keys. Any sentence about the export is therefore unmeasured, whichever
   * way it leans.
   *
   * Derived from the bundle rather than typed out: this iterates every
   * `empty.*` string, so a re-added `absentTitle` or `absentBody` is caught
   * without anyone remembering to add it here.
   */
  it('should claim nothing about the export beyond naming the filter', () => {
    render(emptyList({ label: resultsEN.badges.pending }));

    const interpolate = (s: string) =>
      s
        .replace('{{filterName}}', resultsEN.badges.pending)
        .replace('{{label}}', resultsEN.badges.pending);

    const title = interpolate(resultsEN.empty.filteredTitle);
    expect(screen.getByText(title)).toBeInTheDocument();

    const allowed = new Set([title, resultsEN.empty.resetFilters]);
    for (const value of Object.values(resultsEN.empty)) {
      const rendered = interpolate(value);
      if (allowed.has(rendered)) continue;
      expect(screen.queryByText(rendered)).not.toBeInTheDocument();
    }
  });

  // Pins WHERE the colour from `results-surface-contrast.test.ts` is applied.
  // That file only computes the arithmetic on the pinned token; a revert of
  // this class would leave it green with nothing else to notice the regression.
  it('keeps the empty-state title on the colour the contrast gate measured', () => {
    render(emptyList(applied));

    expect(
      screen.getByText(
        resultsEN.empty.filteredTitle.replace('{{filterName}}', resultsEN.badges.pending)
      )
    ).toHaveClass('text-muted-foreground');
  });

  /** Control: an empty export with no filter applied must not be told a filter emptied it. */
  it('should keep the neutral message when no filter is applied', () => {
    render(emptyList(undefined));

    expect(screen.getByText(resultsEN.empty.noUsers)).toBeInTheDocument();
  });
});

describe('follow-date line', () => {
  const props = {
    fileHash: 'h',
    accountCount: 1,
    accountIndices: null,
    hasLoadedData: true,
    isLoading: false,
  };

  beforeEach(async () => {
    const { useAccountDataSource } = await import('@/hooks/useAccountDataSource');
    vi.mocked(useAccountDataSource).mockReturnValue({
      getAccount: vi.fn(() => ({ username: 'a', badges: { following: 1727654400 } })),
    } as unknown as ReturnType<typeof useAccountDataSource>);
  });

  it('renders the line when the file has zones', () => {
    render(<AccountList {...props} dateZones={{ following: 'utc' }} />);
    expect(screen.getByText('Following since Sep 30, 2024')).toBeInTheDocument();
  });

  it('renders no line and no empty box when dateZones is null', () => {
    const { container } = render(<AccountList {...props} dateZones={null} />);
    expect(container.querySelector('p')).toBeNull();
    expect(container.textContent).not.toMatch(/since/);
  });
});

/**
 * Loading states. A list that is not the answer for the current selection must never
 * render as one: `accountIndices: null` still means "show all", so the status decides.
 */
describe('list states', () => {
  const base = {
    fileHash: 'h',
    accountCount: 100,
    hasLoadedData: true,
    dateZones: null,
  };

  it('should render skeleton rows, not accounts, while loading', () => {
    render(<AccountList {...base} accountIndices={null} listStatus="loading" />);

    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('account-row-skeleton').length).toBeGreaterThan(0);
    expect(screen.getByRole('feed')).toHaveAttribute('aria-busy', 'true');
  });

  it('should keep skeleton rows when a query is typed before the first result', () => {
    // A query typed while the first answer is pending changes the key, not the status:
    // the hook still reports loading (useAccountFiltering.test), and the list holds.
    render(<AccountList {...base} accountIndices={null} listStatus="loading" searchActive />);

    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('account-row-skeleton').length).toBeGreaterThan(0);
  });

  describe('refilter (R1)', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    const rows = () => screen.getByRole('feed').firstElementChild as HTMLElement;

    it('should not dim the list when a refilter resolves within 200 ms', () => {
      const { rerender } = render(
        <AccountList {...base} accountIndices={[1, 2]} listStatus="refreshing" />
      );
      expect(rows()).not.toHaveClass('opacity-45');

      act(() => vi.advanceTimersByTime(150));
      expect(rows()).not.toHaveClass('opacity-45');

      rerender(<AccountList {...base} accountIndices={[1]} listStatus="ready" />);
      act(() => vi.advanceTimersByTime(500));
      expect(rows()).not.toHaveClass('opacity-45');
      expect(screen.getByRole('feed')).toHaveAttribute('aria-busy', 'false');
    });

    it('should dim old rows and mark the feed busy on a slow refilter', () => {
      render(<AccountList {...base} accountIndices={[1, 2]} listStatus="refreshing" />);

      act(() => vi.advanceTimersByTime(200));

      expect(rows()).toHaveClass('opacity-45');
      expect(screen.getByRole('feed')).toHaveAttribute('aria-busy', 'true');
      // old rows stay on screen (the virtualizer stub renders one)
      expect(rows().children.length).toBeGreaterThan(0);
    });
  });

  it('should show only a retry panel on error', async () => {
    const onRetry = vi.fn();
    render(<AccountList {...base} accountIndices={null} listStatus="error" onRetry={onRetry} />);

    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.queryByTestId('account-row-skeleton')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe('the bar above the rows', () => {
  const getAccount = vi.fn();
  const list = (
    headerActions: ReactNode,
    listStatus: 'ready' | 'loading' = 'ready',
    accountIndices: number[] = [0]
  ) => (
    <AccountList
      fileHash="h"
      accountCount={100}
      accountIndices={accountIndices}
      hasLoadedData
      listStatus={listStatus}
      dateZones={null}
      headerActions={headerActions}
    />
  );
  const Nothing = () => null;
  const pill = <button type="button">3 marked</button>;
  const account = { username: 'someone', badges: { following: true } };

  beforeEach(() => {
    getAccount.mockReset();
    vi.mocked(useAccountDataSource).mockReturnValue({
      getAccount,
    } as unknown as ReturnType<typeof useAccountDataSource>);
  });

  it('is there only for a control, and says no title', () => {
    getAccount.mockReturnValue(account);
    const { container, rerender } = render(list(<Nothing />));
    const bar = () => container.querySelector('[data-slot="list-bar"]');
    expect(screen.queryByRole('heading')).toBeNull();
    // Empty, and so hidden by `empty:hidden`: jsdom applies no stylesheet.
    expect(bar()).toBeEmptyDOMElement();
    expect(bar()).toHaveClass('empty:hidden');

    rerender(list(pill));
    expect(bar()).toHaveTextContent(/^3 marked$/);
  });

  it('comes with the first rows, so it pushes nothing down, and then stays', () => {
    const control = () => screen.queryByRole('button', { name: '3 marked' });
    const { rerender } = render(list(pill, 'loading'));
    expect(control()).toBeNull();

    rerender(list(pill));
    const waiting = screen.getByRole('feed');
    expect(control()).toBeNull();

    getAccount.mockReturnValue(account);
    rerender(list(<>{pill}</>));
    expect(control()).toBeInTheDocument();
    expect(screen.getByRole('article')).toBeInTheDocument();
    // A new box, not the waiting one moved down by the bar.
    const rows = screen.getByRole('feed');
    expect(rows).not.toBe(waiting);

    // A fast scroll runs ahead of the data: no account on screen for a moment.
    getAccount.mockReturnValue(undefined);
    rerender(list(pill));
    expect(control()).toBeInTheDocument();
    expect(screen.getByRole('feed')).toBe(rows);
  });

  it('stays while the rows asked for from the empty card load', () => {
    const control = () => screen.queryByRole('button', { name: '3 marked' });
    const { rerender } = render(list(pill, 'ready', []));
    expect(control()).toBeInTheDocument();

    rerender(list(pill));

    expect(screen.queryByRole('article')).toBeNull();
    expect(control()).toBeInTheDocument();
  });
});

describe('empty state with hidden marked rows', () => {
  it('keeps the marked toggle reachable when every account in the filter is marked and hidden', async () => {
    const { useState } = await import('react');
    function Harness() {
      const [shown, setShown] = useState(false);
      return (
        <AccountList
          fileHash="h"
          accountCount={100}
          accountIndices={shown ? [0] : []}
          hasLoadedData
          listStatus="ready"
          dateZones={null}
          headerActions={
            <button type="button" onClick={() => setShown(true)}>
              3 marked
            </button>
          }
        />
      );
    }
    const { useAccountDataSource } = await import('@/hooks/useAccountDataSource');
    vi.mocked(useAccountDataSource).mockReturnValue({
      getAccount: vi.fn(() => ({ username: 'hidden.one', badges: { notFollowingBack: true } })),
    } as unknown as ReturnType<typeof useAccountDataSource>);

    render(<Harness />);
    expect(screen.getByText(resultsEN.empty.noUsers)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '3 marked' }));
    expect(screen.getByRole('link', { name: /@hidden\.one/i })).toBeInTheDocument();
  });
});

describe('cleanup mark overlay wiring', () => {
  it('normalizes mixed-case usernames when looking up marksByUsername and threads profile/undo callbacks', async () => {
    const { useAccountDataSource } = await import('@/hooks/useAccountDataSource');
    vi.mocked(useAccountDataSource).mockReturnValue({
      getAccount: vi.fn(() => ({
        username: 'MixedCase.User',
        badges: { notFollowingBack: true },
      })),
    } as unknown as ReturnType<typeof useAccountDataSource>);

    const onProfileOpen = vi.fn();
    const onUndoMark = vi.fn();
    const marksByUsername = new Map([['mixedcase.user', { state: 'kept' as const }]]);

    render(
      <AccountList
        fileHash="h"
        accountCount={1}
        accountIndices={null}
        hasLoadedData
        listStatus="ready"
        dateZones={null}
        onProfileOpen={onProfileOpen}
        marksByUsername={marksByUsername}
        onUndoMark={onUndoMark}
      />
    );

    expect(screen.getByText('Keep')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: /@MixedCase\.User/i }));
    expect(onProfileOpen).toHaveBeenCalledWith('MixedCase.User', { notFollowingBack: true }, 0);

    const undoBtn = screen.getByRole('button', { name: /Undo @MixedCase\.User/i });
    expect(undoBtn.closest('a')).toBeNull();
    await userEvent.click(undoBtn);
    expect(onUndoMark).toHaveBeenCalledWith('MixedCase.User');
  });
});

describe('onRowsShown', () => {
  const account = { username: 'someone', badges: { following: true } };
  const getAccount = vi.fn();
  const onRowsShown = vi.fn();
  const list = (props: Partial<AccountListProps> = {}) => (
    <AccountList
      fileHash="h"
      accountCount={1}
      accountIndices={null}
      hasLoadedData
      listStatus="ready"
      dateZones={null}
      onRowsShown={onRowsShown}
      {...props}
    />
  );

  beforeEach(() => {
    getAccount.mockReset();
    onRowsShown.mockReset();
    vi.mocked(useAccountDataSource).mockReturnValue({
      getAccount,
    } as unknown as ReturnType<typeof useAccountDataSource>);
  });

  it('waits for a real row, not its skeleton', () => {
    const view = render(list());
    expect(onRowsShown).not.toHaveBeenCalled();

    getAccount.mockReturnValue(account);
    view.rerender(list({ openList: null }));

    expect(onRowsShown).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['an empty list', { accountIndices: [] }],
    ['a loading list', { listStatus: 'loading' }],
    ['a failed list', { listStatus: 'error' }],
    ['no export', { hasLoadedData: false }],
  ] as const)('says nothing for %s', (_name, props) => {
    getAccount.mockReturnValue(account);

    render(list(props as Partial<AccountListProps>));

    expect(onRowsShown).not.toHaveBeenCalled();
  });
});
