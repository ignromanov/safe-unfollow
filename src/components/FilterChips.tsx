import {
  Users,
  UserPlus,
  Heart,
  TrendingDown,
  Clock,
  XCircle,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  AlertTriangle,
  Ghost,
  Info,
} from 'lucide-react';
import {
  BADGES_OVERSTATED_BY_UNREADABLE_REQUESTS,
  badgesAffectedByTruncation,
} from '@/core/badges';
import { BADGE_GROUPS } from '@/core/badges/groups';
import type { BadgeGroupId } from '@/core/badges/groups';
import { namesTruncatedFile } from '@/core/types';
import type { BadgeKey, RelationshipSkew } from '@/core/types';
interface FilterChipsProps {
  selectedFilters: Set<BadgeKey>;
  onFiltersChange: (filters: Set<BadgeKey>) => void;
  filterCounts: Record<BadgeKey, number>;
  /**
   * What each option would yield *against the current selection*, as opposed to
   * `filterCounts`, which is the all-time figure the stat cards show.
   *
   * Nullable, and that is the contract rather than a defensive annotation:
   * `useAccountFiltering` initialises it to `null` and sets it back to `null`
   * when the worker cannot answer, so `null` is the state of every first paint.
   * Absence and zero are different facts — a zero is a measurement that
   * disables an option, absence is no measurement at all and disables nothing.
   */
  candidateCounts: Record<BadgeKey, number> | null;
  /**
   * `candidateCounts` describes a previous selection (they arrive after the toggle): every pill
   * is a skeleton and nothing is disabled on a count that is not for this selection.
   */
  candidateCountsPending?: boolean;
  /** The all-time counts are not read yet: the grid is a skeleton, not eleven "empty" options. */
  countsLoading?: boolean;
  /**
   * The all-time counts failed to load: every option is shown and none is called empty —
   * `{}` would otherwise read as "this export has none of anything".
   */
  countsUnavailable?: boolean;
  /**
   * Marks the notFollowingBack chip as overstated (GH#41). The page-level
   * notice explains why; this is what connects the explanation to the number,
   * since the two are far apart on a phone.
   */
  followRequestsUnreadable?: boolean;
  /**
   * Marks every chip whose count a truncated relationship file corrupts. Unlike
   * the flag above this one is not a single badge: which counts are wrong
   * depends on which file arrived short, so the set comes from
   * `badgesAffectedByTruncation` rather than being named here.
   */
  truncatedRelationshipFile?: RelationshipSkew;
}
import { areFilterHintsHidden, rememberFilterHints } from '@/lib/filter-hints';
import { currentFilterSessionId, recordToggle } from '@/lib/stats/filter-session';
import { filterTelemetry } from '@/lib/stats/filter-step-events';
import { CountPillSkeleton, FilterOptionsSkeleton } from './SkeletonLoader';
import type { ReactNode } from 'react';
import { memo, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

// Module-level icon map (outside component, never re-created)
const BADGE_ICON_MAP: Record<BadgeKey, { icon: typeof Users; defaultClass: string }> = {
  following: { icon: Users, defaultClass: 'text-blue-500' },
  followers: { icon: UserPlus, defaultClass: 'text-emerald-500' },
  mutuals: { icon: Heart, defaultClass: 'text-indigo-500' },
  notFollowingBack: { icon: TrendingDown, defaultClass: 'text-rose-500' },
  notFollowedBack: { icon: Ghost, defaultClass: 'text-amber-500' },
  unfollowed: { icon: XCircle, defaultClass: 'text-rose-600' },
  pending: { icon: Clock, defaultClass: 'text-amber-400' },
  permanent: { icon: Clock, defaultClass: 'text-muted-foreground' },
  restricted: { icon: AlertCircle, defaultClass: 'text-muted-foreground' },
  close: { icon: Heart, defaultClass: 'text-pink-500 fill-current' },
  dismissed: { icon: XCircle, defaultClass: 'text-muted-foreground opacity-60' },
};

// Get icon with correct color based on active state
function getBadgeIcon(type: BadgeKey, isActive: boolean): ReactNode {
  const config = BADGE_ICON_MAP[type];
  const IconComponent = config.icon;
  return (
    <IconComponent
      size={18}
      aria-hidden="true"
      className={isActive ? 'text-primary-foreground' : config.defaultClass}
    />
  );
}

/**
 * The option space, grouped. Membership comes from BADGE_GROUPS and nowhere
 * else — a second list here would be the copy that drifts.
 *
 * Configs rather than raw keys: the option loop and the empty-categories block
 * below both read `cfg.type`, and changing the element type would force an edit
 * in four more places for nothing.
 */
const GROUP_CONFIGS: ReadonlyArray<{
  id: BadgeGroupId;
  configs: Array<{ type: BadgeKey }>;
}> = BADGE_GROUPS.map(group => ({
  id: group.id,
  configs: group.members.map(type => ({ type })),
}));

export const FilterChips = memo(function FilterChips({
  selectedFilters,
  onFiltersChange,
  filterCounts,
  candidateCounts,
  candidateCountsPending = false,
  countsLoading = false,
  countsUnavailable = false,
  followRequestsUnreadable = false,
  truncatedRelationshipFile = 'not-applicable',
}: FilterChipsProps) {
  const { t, i18n } = useTranslation('results');
  const [showEmptyFilters, setShowEmptyFilters] = useState(false);
  // Read in the initializer: this renders only inside an open sheet, never in prerendered HTML.
  const [showHints, setShowHints] = useState(() => !areFilterHintsHidden());
  const hintIdPrefix = useId();

  // Keyed on the page's own locale, never the browser's — `AccountListSection`'s
  // state line already formats from `i18n.language` via `toLocaleString`, and a
  // second source here would read differently in ar/ru/de/id.
  const numberFormatter = useMemo(() => new Intl.NumberFormat(i18n.language), [i18n.language]);

  // Derived, never listed here: which counts a short file corrupts is a fact
  // about the badge arithmetic, and a component naming badge keys by hand would
  // be a second copy of it that drifts (`core/badges/index.ts`).
  const affectedByTruncation = badgesAffectedByTruncation(truncatedRelationshipFile);

  // Resolved once, outside the chip loop, and behind the allow-list the typed
  // key union requires: only `followers` and `following` have a `chipHint`, and
  // the key is built by interpolation. Under the truthiness check this replaced,
  // the three quiet verdicts the union gained on 2026-08-25 would each ask
  // i18next for a key that does not exist — `caveat.truncated.no-skew.chipHint`
  // — and i18next answers a missing key with the key string, so the chip's
  // tooltip would read as a raw dotted path in all ten languages (GH#78).
  //
  // The default above is `not-applicable` rather than a verdict: a caller that
  // passes nothing has told us no comparison happened, which is true, where
  // `no-skew` would be a conclusion nobody reached.
  const truncationHint = namesTruncatedFile(truncatedRelationshipFile)
    ? t(`caveat.truncated.${truncatedRelationshipFile}.chipHint`)
    : '';

  const handleFilterToggle = (filter: BadgeKey) => {
    const newFilters = new Set(selectedFilters);
    const action = newFilters.has(filter) ? 'disable' : 'enable';

    if (newFilters.has(filter)) {
      newFilters.delete(filter);
    } else {
      newFilters.add(filter);
    }

    recordToggle(filter, action, newFilters, 'chip');
    onFiltersChange(newFilters);
  };

  const handleHintsToggle = () => {
    const visible = !showHints;
    setShowHints(visible);
    rememberFilterHints(visible);
    filterTelemetry.hintsToggle(currentFilterSessionId(), visible);
  };

  // Unknown counts are not zero counts: with none read, nothing is hidden as empty.
  const getBadgeCount = (type: BadgeKey) =>
    countsUnavailable ? Number.POSITIVE_INFINITY : filterCounts[type] || 0;

  const emptyFilters = GROUP_CONFIGS.flatMap(group => group.configs).filter(
    cfg => getBadgeCount(cfg.type) === 0
  );

  // Filtered once, here, rather than inline in the section loop below — the
  // group hint needs to know whether ANY section will render before the loop
  // starts, and the "-> null" gate that used to live inside a .map cannot be
  // probed in advance.
  const visibleGroups = GROUP_CONFIGS.map(group => ({
    id: group.id,
    configs: group.configs.filter(cfg => getBadgeCount(cfg.type) > 0),
  })).filter(group => group.configs.length > 0);

  const optionAriaLabel = (option: {
    label: string;
    chipLabel: string;
    isUnavailable: boolean;
    isUnreliable: boolean;
    truncationAffectsChip: boolean;
  }) => {
    // A disabled option says what the selection yields, not that anything is
    // broken — and it says it INSTEAD of the add/remove affordance, which it no
    // longer offers. `filters.unavailable` carries `{{label}}` for exactly this
    // reason, where every hint appended via `chipWithHint` deliberately does
    // not.
    //
    // It replaces the affordance and nothing else. Unavailability and an
    // untrustworthy count are independent facts and they COMPOSE: a truncated
    // file drives `mutuals` and one of the two not-following counts DOWN, so
    // the count that disabled this option may itself be the false one. Returning
    // early on `isUnavailable` dropped the caveat exactly where it matters most
    // — and dropped it only for screen-reader users, who are the ones who cannot
    // see the AlertTriangle rendered beside the label.
    const base = option.isUnavailable
      ? t('filters.unavailable', { label: option.label })
      : option.chipLabel;

    if (!option.isUnreliable) return base;

    // Appended, not a separate element: an aria-label overrides the button's
    // content, so a visually-hidden span inside would never be announced. The
    // join is a translated template, not a hardcoded dash — `ar` and `ja` avoid
    // that character in their own copy and would otherwise get one injected
    // between two non-Latin runs.
    return t('filters.chipWithHint', {
      label: base,
      // One hint, not both, when both causes apply to the same chip. The mark's
      // job is "this number cannot be trusted, read the notice above", and both
      // notices are on the page; reciting two causes inside an aria-label the
      // reader cannot skim would cost more than it explains. Truncation wins
      // because it is the wider damage.
      hint: option.truncationAffectsChip ? truncationHint : t('caveat.followRequests.chipHint'),
    });
  };

  const renderOption = (cfg: { type: BadgeKey }) => {
    const isActive = selectedFilters.has(cfg.type);
    const label = t(`badges.${cfg.type}`);

    // Absence and zero are different facts, and only one of them has a number
    // to show. `undefined` is the state of every first paint, before the first
    // count resolves: no pill, and nothing disabled. A zero is a real
    // measurement — it renders, and it disables.
    const contextual = candidateCountsPending ? undefined : candidateCounts?.[cfg.type];
    const isUnavailable = !isActive && contextual === 0;

    // The count itself is the thing that is wrong, so the mark goes on the chip,
    // not only in the notice above the list (GH#41).
    //
    // "Unreliable" rather than "overstated": a truncated file drives `mutuals`
    // and one of the two not-following counts DOWN, and calling that
    // overstatement would be a second wrong answer on top of the first.
    const truncationAffectsChip = affectedByTruncation.has(cfg.type);
    const isUnreliable =
      truncationAffectsChip ||
      (followRequestsUnreadable && BADGES_OVERSTATED_BY_UNREADABLE_REQUESTS.has(cfg.type));

    // The contextual figure, never the global one: Task 3 exists because
    // `filterCounts` systematically overstates under grouped OR, so leaving it
    // here would hand a screen-reader user the number this surface removed from
    // the screen.
    const chipLabel =
      contextual === undefined
        ? t(isActive ? 'filters.removeFilterPlain' : 'filters.addFilterPlain', { label })
        : t(isActive ? 'filters.removeFilter' : 'filters.addFilter', {
            label,
            count: contextual,
          });

    const hintId = `${hintIdPrefix}-${cfg.type}`;

    return (
      <button
        key={cfg.type}
        type="button"
        onClick={() => {
          // Unavailable stays in the tab order (aria-disabled below, not
          // `disabled`) so `filters.unavailable` reaches a screen-reader user;
          // the click still has to be a no-op.
          if (isUnavailable) return;
          handleFilterToggle(cfg.type);
        }}
        aria-disabled={isUnavailable}
        className={`cursor-pointer flex flex-col items-start justify-between p-4 rounded-2xl text-xs font-bold transition-all border min-h-[85px] relative ${
          isActive
            ? 'bg-primary text-primary-foreground border-primary shadow-md'
            : 'text-muted-foreground border-border bg-muted/40 hover:bg-accent hover:border-primary/40'
        } ${isUnavailable ? 'opacity-50 cursor-not-allowed hover:border-border' : ''}`}
        aria-label={optionAriaLabel({
          label,
          chipLabel,
          isUnavailable,
          isUnreliable,
          truncationAffectsChip,
        })}
        aria-describedby={showHints ? hintId : undefined}
        aria-pressed={isActive}
      >
        <div className="flex items-center justify-between w-full">
          <span>{getBadgeIcon(cfg.type, isActive)}</span>
          {candidateCountsPending && <CountPillSkeleton />}
          {contextual !== undefined && (
            <span
              className={`px-2 py-0.5 rounded-lg text-xs font-black tabular-nums ${
                isActive ? 'bg-white/20 text-primary-foreground' : 'bg-muted text-foreground/70'
              }`}
            >
              {numberFormatter.format(contextual)}
            </span>
          )}
        </div>
        <div className="mt-3 w-full space-y-1 text-start">
          <span className="flex items-center gap-1.5 leading-snug text-xs">
            {label}
            {isUnreliable && (
              <AlertTriangle
                size={13}
                aria-hidden="true"
                className={
                  isActive ? 'text-primary-foreground shrink-0' : 'text-amber-500 shrink-0'
                }
              />
            )}
          </span>
          {showHints && (
            <span
              id={hintId}
              data-slot="filter-chip-hint"
              className={`block text-xs font-normal leading-snug ${
                isActive ? 'text-primary-foreground/90' : 'text-foreground/70'
              }`}
            >
              {t(`filters.hints.${cfg.type}`)}
            </span>
          )}
        </div>
      </button>
    );
  };

  if (countsLoading) return <FilterOptionsSkeleton />;

  return (
    // No card chrome: this is the sheet's content, and the sheet is the card.
    // The title lives once, as SheetContent's visible heading, and the single
    // Reset control lives once, in AppliedFilters.
    <div className="space-y-6">
      {/* One hint above the whole group set, not one per section — the panel
          already scrolls for eleven options, and three identical sentences cost
          more than they explain. Paired with one sheet-level toggle for the
          per-chip explanations so 170px mobile tiles never fight over a second
          44px tap target. */}
      {(visibleGroups.length > 0 || emptyFilters.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {visibleGroups.length > 0 && (
            <p className="text-xs text-muted-foreground">{t('filters.groupHint')}</p>
          )}
          <button
            type="button"
            onClick={handleHintsToggle}
            aria-pressed={showHints}
            className={`cursor-pointer inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors shrink-0 ${
              showHints
                ? 'border-primary/40 bg-primary/10 text-primary-strong hover:bg-primary/15'
                : 'border-border bg-muted/50 text-foreground hover:bg-accent hover:border-primary/40'
            }`}
          >
            <Info size={14} aria-hidden="true" />
            <span>{t(showHints ? 'filters.hideHints' : 'filters.showHints')}</span>
          </button>
        </div>
      )}
      {visibleGroups.map(group => (
        <section key={group.id} className="mt-6 first:mt-0">
          <h3 className="mb-3 text-xs font-black text-muted-foreground uppercase tracking-widest">
            {t(`filters.groups.${group.id}`)}
          </h3>
          <div className="grid grid-cols-2 gap-2.5">{group.configs.map(renderOption)}</div>
        </section>
      ))}

      {/* Empty Categories — one block below the three sections, not split per
          group. It is keyed on the GLOBAL count being zero, which is "this
          export does not contain the badge" — a different fact from "your
          current selection excludes it", which is what disables an option
          inside a section. The two must not be merged. */}
      {emptyFilters.length > 0 && (
        <div className="mt-6 pt-6 border-t border-border">
          <button
            type="button"
            onClick={() => setShowEmptyFilters(!showEmptyFilters)}
            aria-expanded={showEmptyFilters}
            className="cursor-pointer flex min-h-11 items-center justify-between w-full text-xs font-black text-muted-foreground uppercase tracking-widest hover:text-primary-strong transition-colors"
          >
            <span>{t('filters.emptyCategories', { count: emptyFilters.length })}</span>
            {showEmptyFilters ? (
              <ChevronUp size={14} aria-hidden="true" />
            ) : (
              <ChevronDown size={14} aria-hidden="true" />
            )}
          </button>

          {showEmptyFilters && (
            <div className="grid grid-cols-2 gap-2.5 mt-4 animate-in slide-in-from-top-2 duration-300">
              {emptyFilters.map(cfg => (
                <div
                  key={cfg.type}
                  className="flex flex-col items-start justify-between p-4 rounded-2xl text-xs font-bold border border-border bg-muted/20 opacity-60 min-h-[85px]"
                >
                  <div className="flex items-center justify-between w-full">
                    <span>{getBadgeIcon(cfg.type, false)}</span>
                    <span className="px-2 py-0.5 rounded-lg text-xs font-black bg-muted text-muted-foreground">
                      0
                    </span>
                  </div>
                  <div className="mt-3 w-full space-y-1 text-start">
                    <span className="block leading-snug text-xs text-muted-foreground">
                      {t(`badges.${cfg.type}`)}
                    </span>
                    {showHints && (
                      <span
                        data-slot="filter-chip-hint"
                        className="block text-xs font-normal leading-snug text-foreground/70"
                      >
                        {t(`filters.hints.${cfg.type}`)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
});
