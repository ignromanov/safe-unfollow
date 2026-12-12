import { vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FilterChips } from '@/components/FilterChips';
import { BADGE_ORDER } from '@/core/badges';
import { BADGE_GROUPS } from '@/core/badges/groups';
import type { BadgeKey } from '@/core/types';
import resultsEN from '@/locales/en/results.json';
import {
  buildFilterSummary,
  currentFilterSessionId,
  resetFilterSession,
} from '@/lib/stats/filter-session';
import { filterTelemetry } from '@/lib/stats/filter-step-events';

// react-i18next is already mocked globally in vitest.setup.ts

describe('FilterChips Component', () => {
  const defaultFilterCounts: Record<BadgeKey, number> = {
    followers: 100,
    following: 150,
    mutuals: 50,
    notFollowingBack: 25,
    notFollowedBack: 10,
    unfollowed: 5,
    pending: 3,
    permanent: 2,
    restricted: 1,
    close: 8,
    dismissed: 0,
  };

  const defaultProps = {
    selectedFilters: new Set<BadgeKey>(),
    onFiltersChange: vi.fn(),
    filterCounts: defaultFilterCounts,
    // With nothing selected the contextual count and the all-time count are the
    // same number, which is what production computes too. The two are separate
    // props because they diverge the moment a filter is on, and the tests that
    // care about the difference say so explicitly.
    candidateCounts: defaultFilterCounts,
    isFiltering: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    // Module state, shared with every other suite in the run.
    resetFilterSession();
    // The hint toggle is remembered here.
    localStorage.clear();
  });

  describe('rendering', () => {
    // Re-pointed from `filters.title`: this component no longer renders a card
    // header. The title lives once, as SheetContent's visible heading
    // (`AccountListSection`), and a group heading is what proves this rendered.
    it('should render without crashing', () => {
      render(<FilterChips {...defaultProps} />);

      expect(
        screen.getByRole('heading', { name: resultsEN.filters.groups.relationship })
      ).toBeInTheDocument();
    });

    it('should render filter chips for badges with non-zero counts', () => {
      render(<FilterChips {...defaultProps} />);

      expect(screen.getByText(resultsEN.badges.followers)).toBeInTheDocument();
      expect(screen.getByText(resultsEN.badges.following)).toBeInTheDocument();
      expect(screen.getByText(resultsEN.badges.mutuals)).toBeInTheDocument();
      expect(screen.getByText(resultsEN.badges.notFollowingBack)).toBeInTheDocument();
    });

    // The pill reads the contextual map, not the all-time one. Passed
    // explicitly rather than leaning on defaultProps so the source of these
    // three numbers is visible in the test that asserts them.
    it('should display badge counts', () => {
      render(<FilterChips {...defaultProps} candidateCounts={defaultFilterCounts} />);

      expect(screen.getByText('100')).toBeInTheDocument();
      expect(screen.getByText('150')).toBeInTheDocument();
      expect(screen.getByText('50')).toBeInTheDocument();
    });

    // The large number moved to candidateCounts with the pill it is rendered
    // in; filterCounts keeps a non-zero followers so the option still renders.
    // Locale separators are what this test is for and that behaviour survives.
    it('should format large counts with locale separators', () => {
      const propsWithLargeCounts = {
        ...defaultProps,
        candidateCounts: {
          ...defaultFilterCounts,
          followers: 1234567,
        },
      };

      render(<FilterChips {...propsWithLargeCounts} />);

      expect(screen.getByText('1,234,567')).toBeInTheDocument();
    });

    // The formatter must follow the PAGE locale (`i18n.language`), not the
    // browser's — `AccountListSection`'s own state line already reads
    // `i18n.language`, and a component-level `new Intl.NumberFormat()` with no
    // argument follows the host instead, disagreeing with it in ar/ru/de/id.
    // A call-argument spy is the only way to see this: the mocked `i18n.language`
    // is 'en', which happens to format identically to the host default here, so
    // the rendered digits alone would not tell the two sources apart.
    it('should build the number formatter from i18n.language, not the host locale', () => {
      const formatSpy = vi.spyOn(Intl, 'NumberFormat');

      render(<FilterChips {...defaultProps} />);

      expect(formatSpy).toHaveBeenCalledWith('en');

      formatSpy.mockRestore();
    });

    // Was 'should show filter icon in header'. The header and its Filter icon
    // moved to the sheet trigger in AccountListSection; what this component
    // still owns is the per-option badge icon, so that is what it now checks.
    it('should show a badge icon on an option', () => {
      render(<FilterChips {...defaultProps} />);

      const followersOption = screen.getByRole('button', { name: /Add Followers filter/i });
      expect(followersOption.querySelector('svg')).toBeInTheDocument();
    });

    // The option grid used to carry `lg:grid-cols-1`, correct only while this
    // component was itself the sidebar card. It now renders exclusively inside
    // the sheet (`AccountListSection.tsx`), where `lg` stacks eleven options
    // one per row in a 472px-wide centred dialog — two columns hold at every
    // width the sheet renders at.
    it('should keep two columns at every breakpoint', () => {
      const { container } = render(<FilterChips {...defaultProps} />);

      // Brings the Empty Categories grid into the DOM — under `defaultProps`
      // it starts collapsed behind this toggle, and the section grid alone
      // would not catch a regression on the second `lg:grid-cols-1` removal.
      fireEvent.click(screen.getByText(/Empty Categories/i));

      const grids = container.querySelectorAll('.grid');
      expect(grids.length).toBeGreaterThan(0); // the instrument fired
      for (const grid of grids) {
        expect(grid.className).toContain('grid-cols-2');
        expect(grid.className).not.toMatch(/lg:grid-cols-1/);
      }
    });
  });

  describe('filter interactions', () => {
    it('should call onFiltersChange when clicking a filter chip', () => {
      const mockOnFiltersChange = vi.fn();
      render(<FilterChips {...defaultProps} onFiltersChange={mockOnFiltersChange} />);

      const followersButton = screen.getByRole('button', { name: /followers/i });
      fireEvent.click(followersButton);

      expect(mockOnFiltersChange).toHaveBeenCalledTimes(1);
      const newFilters = mockOnFiltersChange.mock.calls[0][0];
      expect(newFilters.has('followers')).toBe(true);
    });

    it('should toggle filter off when clicking an active filter', () => {
      const mockOnFiltersChange = vi.fn();
      const selectedFilters = new Set<BadgeKey>(['followers']);

      render(
        <FilterChips
          {...defaultProps}
          selectedFilters={selectedFilters}
          onFiltersChange={mockOnFiltersChange}
        />
      );

      const followersButton = screen.getByRole('button', { name: /followers/i });
      fireEvent.click(followersButton);

      expect(mockOnFiltersChange).toHaveBeenCalledTimes(1);
      const newFilters = mockOnFiltersChange.mock.calls[0][0];
      expect(newFilters.has('followers')).toBe(false);
    });

    it('should have aria-pressed=true for active filters', () => {
      const selectedFilters = new Set<BadgeKey>(['followers']);

      render(<FilterChips {...defaultProps} selectedFilters={selectedFilters} />);

      const followersButton = screen.getByRole('button', { name: /followers/i });
      expect(followersButton).toHaveAttribute('aria-pressed', 'true');
    });

    it('should have aria-pressed=false for inactive filters', () => {
      render(<FilterChips {...defaultProps} />);

      const followersButton = screen.getByRole('button', { name: /followers/i });
      expect(followersButton).toHaveAttribute('aria-pressed', 'false');
    });
  });

  describe('empty categories', () => {
    it('should show empty categories toggle when some badges have zero count', () => {
      render(<FilterChips {...defaultProps} />);

      expect(screen.getByText(/Empty Categories/i)).toBeInTheDocument();
    });

    it('should not show empty categories section when all badges have counts', () => {
      const allNonZeroCounts: Record<BadgeKey, number> = {
        followers: 100,
        following: 150,
        mutuals: 50,
        notFollowingBack: 25,
        notFollowedBack: 10,
        unfollowed: 5,
        pending: 3,
        permanent: 2,
        restricted: 1,
        close: 8,
        dismissed: 1, // Now non-zero
      };

      render(<FilterChips {...defaultProps} filterCounts={allNonZeroCounts} />);

      expect(screen.queryByText(/Empty Categories/i)).not.toBeInTheDocument();
    });

    it('should toggle empty categories visibility when clicked', () => {
      render(<FilterChips {...defaultProps} />);

      const toggleButton = screen.getByText(/Empty Categories/i);

      const dismissedChips = screen.queryAllByText(resultsEN.badges.dismissed);
      expect(dismissedChips).toHaveLength(0);

      fireEvent.click(toggleButton);

      expect(screen.getByText(resultsEN.badges.dismissed)).toBeInTheDocument();
    });

    // text-zinc-400 alone measured 2.63:1 on the card in light mode, below the
    // 4.5:1 normal-text minimum. text-muted-foreground clears it in both themes
    // (4.85:1 light, 8.45:1 dark).
    it('should keep the toggle and its labels above the AA contrast minimum', () => {
      render(<FilterChips {...defaultProps} />);

      const toggleButton = screen.getByText(/Empty Categories/i);
      // The class lives on the <button>; getByText matches the <span> inside it.
      expect(toggleButton.closest('button')).toHaveClass('text-muted-foreground');

      fireEvent.click(toggleButton);

      expect(screen.getByText(resultsEN.badges.dismissed)).toHaveClass('text-muted-foreground');
    });
  });

  describe('multiple filters', () => {
    it('should allow selecting multiple filters', () => {
      const mockOnFiltersChange = vi.fn();
      const selectedFilters = new Set<BadgeKey>(['followers']);

      render(
        <FilterChips
          {...defaultProps}
          selectedFilters={selectedFilters}
          onFiltersChange={mockOnFiltersChange}
        />
      );

      // Click on following (which is not selected)
      // Use exact aria-label pattern to avoid matching "Not following back"
      const followingButton = screen.getByRole('button', {
        name: /Add Following filter/i,
      });
      fireEvent.click(followingButton);

      expect(mockOnFiltersChange).toHaveBeenCalledTimes(1);
      const newFilters = mockOnFiltersChange.mock.calls[0][0];
      expect(newFilters.has('followers')).toBe(true);
      expect(newFilters.has('following')).toBe(true);
    });
  });

  describe('translations', () => {
    it('should use translated badge labels', () => {
      render(<FilterChips {...defaultProps} />);

      expect(screen.getByText(resultsEN.badges.followers)).toBeInTheDocument();
      expect(screen.getByText(resultsEN.badges.following)).toBeInTheDocument();
      expect(screen.getByText(resultsEN.badges.mutuals)).toBeInTheDocument();
      expect(screen.getByText(resultsEN.badges.notFollowingBack)).toBeInTheDocument();
    });

    // Re-pointed for the same reason as 'should render without crashing': the
    // component's own translated heading is now the group label.
    it('should use translated group headings', () => {
      render(<FilterChips {...defaultProps} />);

      expect(
        screen.getByRole('heading', { name: resultsEN.filters.groups.requests })
      ).toBeInTheDocument();
    });
  });

  /**
   * The page-level notice explains the problem; the chip is where the wrong
   * number is actually read, and on a phone the two are a scroll apart.
   */
  describe('marks on counts that cannot be trusted', () => {
    const chipName = (fragment: string) =>
      screen.getByRole('button', { name: new RegExp(fragment, 'i') });

    const hint = resultsEN.caveat.followRequests.chipHint;
    const hintPattern = new RegExp(hint.slice(0, 20), 'i');
    const truncatedHint = resultsEN.caveat.truncated.followers.chipHint;
    const truncatedPattern = new RegExp(truncatedHint.slice(0, 20), 'i');

    it('marks the notFollowingBack chip when a follow-requests file was unreadable', () => {
      render(<FilterChips {...defaultProps} followRequestsUnreadable />);

      const chipLabel = resultsEN.filters.addFilter
        .replace('{{label}}', resultsEN.badges.notFollowingBack)
        .replace('{{count, number}}', '25');

      // The whole accessible name, not a fragment: the separator between the
      // two halves comes from `filters.chipWithHint`, which is what lets `ar`
      // and `ja` join them without the em dash their own copy avoids. A
      // hardcoded dash in the component would pass a fragment match and fail
      // this one.
      expect(chipName('Add Not following back filter')).toHaveAccessibleName(
        resultsEN.filters.chipWithHint.replace('{{label}}', chipLabel).replace('{{hint}}', hint)
      );
    });

    it('leaves every other chip alone', () => {
      render(<FilterChips {...defaultProps} followRequestsUnreadable />);

      expect(chipName('Add Followers filter')).not.toHaveAccessibleName(hintPattern);
    });

    it('marks nothing when the follow-requests files read fine', () => {
      render(<FilterChips {...defaultProps} />);

      expect(chipName('Add Not following back filter')).not.toHaveAccessibleName(hintPattern);
    });

    /**
     * Four chips, not one, and not the same four in both directions. A short
     * followers file drives notFollowingBack UP while driving followers,
     * mutuals and notFollowedBack DOWN, so the mark cannot mean "overstated"
     * and cannot be a single badge.
     */
    it('marks every chip a short followers file corrupts', () => {
      render(<FilterChips {...defaultProps} truncatedRelationshipFile="followers" />);

      for (const label of [
        'Add Not following back filter',
        'Add Not followed back filter',
        'Add Followers filter',
        'Add Mutuals filter',
      ]) {
        expect(chipName(label)).toHaveAccessibleName(truncatedPattern);
      }
    });

    it('marks the other set when the other file is the short one', () => {
      render(<FilterChips {...defaultProps} truncatedRelationshipFile="following" />);

      expect(chipName('Add Following filter')).toHaveAccessibleName(
        new RegExp(resultsEN.caveat.truncated.following.chipHint.slice(0, 20), 'i')
      );
      expect(chipName('Add Followers filter')).not.toHaveAccessibleName(truncatedPattern);
    });

    it('marks nothing when neither file looks short', () => {
      render(<FilterChips {...defaultProps} />);

      expect(chipName('Add Mutuals filter')).not.toHaveAccessibleName(truncatedPattern);
    });

    /**
     * Both causes can hit notFollowingBack at once. The chip carries one hint,
     * because its job is "this number cannot be trusted, read the notice", and
     * both notices are on the page — reciting two causes inside an aria-label
     * costs more than it explains.
     */
    it('gives one hint, not two, when both causes apply to the same chip', () => {
      render(
        <FilterChips
          {...defaultProps}
          followRequestsUnreadable
          truncatedRelationshipFile="followers"
        />
      );

      const name = chipName('Add Not following back filter');
      expect(name).toHaveAccessibleName(truncatedPattern);
      expect(name).not.toHaveAccessibleName(hintPattern);
    });
  });

  // An active chip fills with --primary. A literal white on it measures 3.95:1 in
  // light and 3.30:1 in dark; inside the bg-white/20 count pill it drops further,
  // to 2.97:1 and 2.53:1, which fails even the 3:1 allowance for graphics.
  describe('active chip drives its text from the token, not a literal colour', () => {
    const renderWithActiveChip = () =>
      render(<FilterChips {...defaultProps} selectedFilters={new Set<BadgeKey>(['following'])} />);

    const activeChip = () => screen.getByRole('button', { pressed: true, name: /following/i });

    it('has no literal text-white anywhere in the active chip', () => {
      renderWithActiveChip();

      const chip = activeChip();
      // `querySelectorAll` does not return the element it is called on, so the
      // chip itself has to be prepended — without it this assertion stays green
      // while the chip's own class carries the literal (verified by mutation).
      const candidates = [chip, ...Array.from(chip.querySelectorAll<HTMLElement>('*'))];
      // bg-white/20 is a surface tint and stays — it lightens the fill, which is
      // what lifts the dark token on it to 6.84:1 (light) / 8.03:1 (dark).
      const offenders = candidates.filter(el => /(?<!bg-)\btext-white\b/.test(el.className));
      expect(offenders.map(el => el.className)).toEqual([]);
    });

    it('colours the chip itself with text-primary-foreground', () => {
      renderWithActiveChip();

      expect(activeChip()).toHaveClass('bg-primary', 'text-primary-foreground');
    });

    it('colours the count pill with the token', () => {
      renderWithActiveChip();

      const pill = screen.getByText('150');
      expect(pill).toHaveClass('bg-white/20', 'text-primary-foreground');
    });

    it('colours the badge icon with the token', () => {
      renderWithActiveChip();

      const icon = activeChip().querySelector('svg');
      expect(icon).toHaveClass('text-primary-foreground');
    });

    // The GH#41 marker renders on a condition, so it is absent from every case
    // above — and it arrived carrying the literal this describe forbids while
    // all of them stayed green. `toHaveClass`, not the class sweep: an SVG's
    // `className` is an SVGAnimatedString, so the regex above reads
    // "[object SVGAnimatedString]" and matches nothing on any icon.
    it('colours the unreliable-count marker with the token', () => {
      render(
        <FilterChips
          {...defaultProps}
          selectedFilters={new Set<BadgeKey>(['notFollowingBack'])}
          followRequestsUnreadable
        />
      );

      const chip = screen.getByRole('button', { pressed: true, name: /not following back/i });
      const icons = chip.querySelectorAll('svg');
      // Badge icon first, marker second — the marker sits beside the label.
      expect(icons).toHaveLength(2);
      expect(icons[1]).toHaveClass('text-primary-foreground');
      expect(icons[1]).not.toHaveClass('text-white');
    });
  });

  /**
   * The option space is three labelled sections, and an option that would
   * yield nothing with the current selection is disabled rather than hidden.
   *
   * The count on an option is the CONTEXTUAL one — what this option adds to
   * what is already selected — not the all-time figure the stat cards show.
   */
  describe('grouped option space', () => {
    const allAvailable = Object.fromEntries(BADGE_ORDER.map(b => [b, 10])) as Record<
      BadgeKey,
      number
    >;

    it('should render a heading for every group', () => {
      render(<FilterChips {...defaultProps} candidateCounts={allAvailable} />);

      for (const group of BADGE_GROUPS) {
        expect(
          screen.getByRole('heading', { name: resultsEN.filters.groups[group.id] })
        ).toBeInTheDocument();
      }
    });

    // `groupHint` used to sit inside the per-group loop and render once per
    // section — three identical sentences in a panel that already scrolls for
    // eleven options. It belongs once, above the whole group set.
    it('should render filters.groupHint once, not once per group', () => {
      render(<FilterChips {...defaultProps} candidateCounts={allAvailable} />);

      // More than one group renders with allAvailable (verified above), so this
      // would catch a regression back to the per-group placement.
      expect(screen.getAllByText(resultsEN.filters.groupHint)).toHaveLength(1);
    });

    // An option that yields nothing stays reachable: `aria-disabled`, not
    // `disabled` — the latter removes the button from the tab order, so a
    // keyboard or screen-reader user could never reach `filters.unavailable`,
    // the string written specifically to explain why the option is unavailable.
    it('should mark an option that yields nothing as aria-disabled, and keep it reachable', () => {
      const mockOnFiltersChange = vi.fn();
      render(
        <FilterChips
          {...defaultProps}
          onFiltersChange={mockOnFiltersChange}
          selectedFilters={new Set<BadgeKey>(['notFollowingBack'])}
          candidateCounts={{ ...allAvailable, pending: 0 }}
        />
      );

      const pendingOption = screen.getByRole('button', {
        name: new RegExp(resultsEN.badges.pending),
      });

      // Still in the tab order, so assistive tech can reach it...
      expect(pendingOption).not.toBeDisabled();
      expect(pendingOption).toHaveAttribute('aria-disabled', 'true');
      expect(pendingOption).toHaveAccessibleName(
        resultsEN.filters.unavailable.replace('{{label}}', resultsEN.badges.pending)
      );

      // ...but a click is still a no-op — aria-disabled carries no browser
      // enforcement of its own.
      fireEvent.click(pendingOption);
      expect(mockOnFiltersChange).not.toHaveBeenCalled();

      // Inert for analytics too, not only for state: `recordToggle` sits on the
      // line right before `onFiltersChange` inside `handleFilterToggle`, so a
      // guard that only proved the state side inert could still let a click on
      // an unavailable option leave a row in the session summary. `662bdd7`
      // exists because that exact coupling came apart once.
      expect(buildFilterSummary()).toBeNull();
    });

    // Control. Without it a component that marked everything aria-disabled
    // would pass. `toBeEnabled()` cannot serve this any more: jest-dom defines
    // it as the absence of the `disabled` attribute, which the component never
    // sets — aria-disabled is a separate attribute it does not read — so every
    // option button passes `toBeEnabled()` regardless of this component's own
    // behaviour. The mechanism this control actually guards is `aria-disabled`.
    it('should leave an option that yields rows enabled', () => {
      render(
        <FilterChips
          {...defaultProps}
          selectedFilters={new Set<BadgeKey>(['notFollowingBack'])}
          candidateCounts={{ ...allAvailable, pending: 0 }}
        />
      );

      expect(
        screen.getByRole('button', { name: new RegExp(resultsEN.badges.notFollowedBack) })
      ).not.toHaveAttribute('aria-disabled', 'true');
    });

    // Control. Without it a component still rendering `filterCounts` under the
    // new prop name would pass.
    it('should show the contextual count, not the global one', () => {
      render(
        <FilterChips
          {...defaultProps}
          filterCounts={{ ...defaultFilterCounts, notFollowedBack: 999 }}
          selectedFilters={new Set<BadgeKey>(['notFollowingBack'])}
          candidateCounts={{ ...allAvailable, notFollowedBack: 42 }}
        />
      );

      expect(screen.getByText('42')).toBeInTheDocument();
      expect(screen.queryByText('999')).not.toBeInTheDocument();
    });

    /**
     * The intersection nothing covered: a chip that is BOTH disabled and
     * carrying an untrustworthy count.
     *
     * It is not a corner case. A truncated followers file drives `mutuals`
     * DOWN, so the zero that disables this option may itself be the false
     * number — which is exactly when a reader needs to be told the count is
     * suspect. The sighted reader still gets the AlertTriangle; before this,
     * the screen-reader reader got a flat "no accounts with your current
     * selection" with the caveat stripped.
     */
    it('should keep the untrustworthy-count caveat on an option that is also disabled', () => {
      render(
        <FilterChips
          {...defaultProps}
          truncatedRelationshipFile="followers"
          selectedFilters={new Set<BadgeKey>(['notFollowingBack'])}
          candidateCounts={{ ...allAvailable, mutuals: 0 }}
        />
      );

      const unavailable = resultsEN.filters.unavailable.replace(
        '{{label}}',
        resultsEN.badges.mutuals
      );

      expect(
        screen.getByRole('button', { name: new RegExp(resultsEN.badges.mutuals) })
      ).toHaveAccessibleName(
        resultsEN.filters.chipWithHint
          .replace('{{label}}', unavailable)
          .replace('{{hint}}', resultsEN.caveat.truncated.followers.chipHint)
      );
    });

    // Control on the composition: without it, a component that appended the
    // caveat to EVERY disabled option — trustworthy or not — would pass the
    // test above.
    it('should not invent a caveat for a disabled option whose count is sound', () => {
      render(
        <FilterChips
          {...defaultProps}
          selectedFilters={new Set<BadgeKey>(['notFollowingBack'])}
          candidateCounts={{ ...allAvailable, mutuals: 0 }}
        />
      );

      expect(
        screen.getByRole('button', { name: new RegExp(resultsEN.badges.mutuals) })
      ).toHaveAccessibleName(
        resultsEN.filters.unavailable.replace('{{label}}', resultsEN.badges.mutuals)
      );
    });

    // The gate on the null contract, and the one that goes red under `?? 0`.
    // `null` is not a rare error path: it is the state of every first paint,
    // before the first count resolves.
    it('should render no count and disable nothing before the counts arrive', () => {
      render(
        <FilterChips
          {...defaultProps}
          selectedFilters={new Set<BadgeKey>(['notFollowingBack'])}
          candidateCounts={null}
        />
      );

      // No count, rather than a zero: a measurement not taken renders as nothing.
      expect(screen.queryByText('100')).not.toBeInTheDocument();
      expect(screen.queryByText('0')).not.toBeInTheDocument();

      // And absence disables nothing. Every option the export contains stays
      // live. A loop over what is rendered, not a hand-named two or three: an
      // enumerated assertion passes while the badges it forgot are dead.
      const options = screen.getAllByRole('button', { pressed: false });
      expect(options.length).toBeGreaterThan(0); // the instrument fired
      for (const button of options) {
        expect(button).toBeEnabled();
      }
    });
  });

  /**
   * The chips are one of the two surfaces that mutate the filter set, and the
   * only one that records `'chip'` from inside a sheet. They emit nothing of
   * their own any more: the per-toggle event is gone and what they do instead is
   * accumulate into the session summary.
   */
  describe('filter session accumulation', () => {
    /** Derived from the rendered surface, never from a hand-written badge name. */
    const firstOptionFor = (badge: BadgeKey) =>
      screen.getByRole('button', {
        name: new RegExp(resultsEN.badges[badge], 'i'),
      });

    it('records an enable against the chip source', () => {
      render(<FilterChips {...defaultProps} />);

      fireEvent.click(firstOptionFor('unfollowed'));

      const summary = buildFilterSummary();
      expect(summary?.sourceMix).toEqual({ chip: 1 });
      expect(summary?.filtersUsed).toEqual({ unfollowed: 1 });
      expect(summary?.maxActive).toBe(1);
    });

    it('records a disable as a toggle without ranking the badge', () => {
      render(<FilterChips {...defaultProps} selectedFilters={new Set<BadgeKey>(['unfollowed'])} />);

      fireEvent.click(firstOptionFor('unfollowed'));

      const summary = buildFilterSummary();
      expect(summary?.toggleCount).toBe(1);
      expect(summary?.sourceMix).toEqual({ chip: 1 });
      // Disables are what made `unfollowed` look like the most-used filter for
      // months. They count as activity and never as a use.
      expect(summary?.filtersUsed).toEqual({});
    });
  });

  describe('loading states', () => {
    const zeros = Object.fromEntries(Object.keys(defaultFilterCounts).map(k => [k, 0])) as Record<
      BadgeKey,
      number
    >;

    it('should show pill skeletons and disable nothing while candidate counts are pending', () => {
      const { container } = render(
        <FilterChips {...defaultProps} candidateCounts={zeros} candidateCountsPending />
      );

      expect(container.querySelectorAll('[aria-disabled="true"]')).toHaveLength(0);
      expect(screen.getAllByTestId('count-pill-skeleton').length).toBeGreaterThan(0);
    });

    it('should draw option skeletons, not empty categories, while the all-time counts load', () => {
      const { container } = render(
        <FilterChips
          {...defaultProps}
          filterCounts={{} as Record<BadgeKey, number>}
          countsLoading
        />
      );

      expect(screen.getByTestId('filter-options-skeleton')).toBeInTheDocument();
      expect(container.textContent).not.toMatch(/\d/);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('should not call every option empty when the all-time counts failed to load', () => {
      render(
        <FilterChips
          {...defaultProps}
          filterCounts={{} as Record<BadgeKey, number>}
          candidateCounts={null}
          countsUnavailable
        />
      );

      expect(screen.queryByText(/empty categor/i)).not.toBeInTheDocument();
      expect(screen.getByText(resultsEN.badges.notFollowingBack)).toBeInTheDocument();
    });
  });

  describe('inline hints toggle (Hybrid A)', () => {
    it('shows per-chip hints by default and wires aria-describedby', () => {
      render(<FilterChips {...defaultProps} />);

      const toggle = screen.getByRole('button', { name: resultsEN.filters.hideHints });
      expect(toggle).toHaveAttribute('aria-pressed', 'true');
      expect(toggle).toHaveClass('min-h-11');

      const hint = screen.getByText(resultsEN.filters.hints.unfollowed);
      const chip = screen.getByRole('button', {
        name: new RegExp(`Add ${resultsEN.badges.unfollowed} filter`),
      });
      expect(hint).toBeInTheDocument();
      expect(chip).toHaveAttribute('aria-describedby', hint.id);
    });

    it('hides and restores hints via the sheet-level toggle without touching selectedFilters', () => {
      render(<FilterChips {...defaultProps} />);

      const hideBtn = screen.getByRole('button', { name: resultsEN.filters.hideHints });
      fireEvent.click(hideBtn);

      expect(defaultProps.onFiltersChange).not.toHaveBeenCalled();
      expect(screen.queryByText(resultsEN.filters.hints.unfollowed)).not.toBeInTheDocument();
      const chip = screen.getByRole('button', {
        name: new RegExp(`Add ${resultsEN.badges.unfollowed} filter`),
      });
      expect(chip).not.toHaveAttribute('aria-describedby');

      const showBtn = screen.getByRole('button', { name: resultsEN.filters.showHints });
      expect(showBtn).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(showBtn);

      expect(screen.getByText(resultsEN.filters.hints.unfollowed)).toBeInTheDocument();
    });

    it('shows hints inside expanded empty categories too and hides them when toggled off', () => {
      render(<FilterChips {...defaultProps} />);

      fireEvent.click(screen.getByRole('button', { name: /Empty Categories/i }));
      expect(screen.getByText(resultsEN.filters.hints.dismissed)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: resultsEN.filters.hideHints }));
      expect(screen.queryByText(resultsEN.filters.hints.dismissed)).not.toBeInTheDocument();
    });

    it('keeps the hints hidden the next time the sheet opens', () => {
      // Closing the sheet unmounts this component, so a remount is a reopen.
      const { unmount } = render(<FilterChips {...defaultProps} />);
      fireEvent.click(screen.getByRole('button', { name: resultsEN.filters.hideHints }));
      unmount();

      const reopened = render(<FilterChips {...defaultProps} />);
      expect(screen.queryByText(resultsEN.filters.hints.unfollowed)).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: resultsEN.filters.showHints }));
      reopened.unmount();

      render(<FilterChips {...defaultProps} />);
      expect(screen.getByText(resultsEN.filters.hints.unfollowed)).toBeInTheDocument();
    });

    it('reports each press with the state it led to, and nothing on open', () => {
      const toggleSpy = vi.spyOn(filterTelemetry, 'hintsToggle');
      const id = currentFilterSessionId();
      const { unmount } = render(<FilterChips {...defaultProps} />);
      expect(toggleSpy).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: resultsEN.filters.hideHints }));
      expect(toggleSpy.mock.calls).toEqual([[id, false]]);

      // The remembered choice is read on reopen and never sent.
      unmount();
      render(<FilterChips {...defaultProps} />);
      expect(toggleSpy).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole('button', { name: resultsEN.filters.showHints }));
      expect(toggleSpy.mock.calls[1]).toEqual([id, true]);
    });

    it('does not count as filtering', () => {
      render(<FilterChips {...defaultProps} />);
      fireEvent.click(screen.getByRole('button', { name: resultsEN.filters.hideHints }));

      // A press must not turn a visit that never filtered into a filtering session.
      expect(buildFilterSummary()).toBeNull();
    });
  });
});
