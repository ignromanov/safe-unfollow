import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { namesTruncatedFile, type RelationshipSkew } from '@/core/types';
import { ACCOUNT_LISTS, MAIN_LISTS, type ListId } from './list-visuals';
import { useListEntry } from './use-list-entry';

/** The lists that have a sentence of their own; the rare badges go by name and count. */
const HEADLINED = [...MAIN_LISTS, ...ACCOUNT_LISTS] as const;
type Headlined = (typeof HEADLINED)[number];
const hasHeadline = (list: ListId): list is Headlined =>
  (HEADLINED as readonly ListId[]).includes(list);

const SUBLINE = 'mt-[5px] text-[15px] font-medium text-muted-foreground';

export function ResultsHeading({
  openList,
  filterCount,
  count,
  truncated,
  titleRef,
}: {
  /** `null`: several filters are combined. */
  openList: ListId | null;
  filterCount: number;
  count: number | null;
  truncated: RelationshipSkew;
  /** Takes focus when the control that changed the list is gone with it. */
  titleRef?: Ref<HTMLHeadingElement>;
}) {
  const { t } = useTranslation('results');
  const entry = useListEntry({
    counts: openList === null || count === null ? null : { [openList]: count },
    totalCount: count ?? 0,
    truncated,
  });

  let title: string;
  // What goes before the number under the title; `null`: the title already says it.
  let mark: string | null = null;
  if (openList === null) {
    title = t('lists.filters', { count: filterCount });
    mark = '';
  } else if (count !== null && !namesTruncatedFile(truncated) && hasHeadline(openList)) {
    // An incomplete export cannot say who does not follow back, so it never gets here.
    title = t(`lists.headline.${openList}`, { count });
  } else {
    ({ name: title, mark } = entry(openList));
  }

  return (
    // No live region here: the one in `ResultsFrame` was there before this text.
    <div>
      <h1
        ref={titleRef}
        tabIndex={-1}
        className="scroll-mt-24 rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/80 font-display text-[25px] leading-[1.25] font-extrabold tracking-[-0.03em] text-balance text-foreground lg:text-4xl lg:leading-[1.25] rtl:tracking-normal"
      >
        {title}
      </h1>
      {count !== null && mark !== null && (
        <p className={SUBLINE}>
          {mark}
          {t('lists.accounts', { count })}
        </p>
      )}
      {/* A combination first seen with a search on has no size yet: its line keeps its place, or
          clearing the search would push the field down. */}
      {openList === null && count === null && (
        <p aria-hidden="true" className={SUBLINE}>
          &nbsp;
        </p>
      )}
    </div>
  );
}
