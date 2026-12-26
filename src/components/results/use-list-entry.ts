import { useTranslation } from 'react-i18next';
import { badgesAffectedByTruncation } from '@/core/badges';
import type { BadgeKey, RelationshipSkew } from '@/core/types';
import { openListOf } from '@/lib/results/open-list';
import type { ReadyMadeCounts, ReadyMadeId } from '@/lib/results/ready-made';
import type { ListId } from './list-visuals';

export interface ListPickerProps {
  openList: ListId | null;
  /** `null`: not read or failed, so no numbers are shown. */
  counts: Record<BadgeKey, number> | null;
  totalCount: number;
  truncated: RelationshipSkew;
  onChoose: (list: ListId) => void;
  /** The parts of the lists. The open one is a part of `openList`. */
  readyMade: {
    selected: ReadyMadeId | null;
    counts: ReadyMadeCounts | null;
    onChoose: (id: ReadyMadeId) => void;
  };
}

/** What the rail and the menu both say about a list: its name, its count and the two as one label. */
export function useListEntry({
  counts,
  totalCount,
  truncated,
}: Pick<ListPickerProps, 'totalCount' | 'truncated'> & {
  counts: Partial<Record<BadgeKey, number>> | null;
}) {
  const { t, i18n } = useTranslation('results');
  const doubtful = badgesAffectedByTruncation(truncated);

  return (list: ListId) => {
    const name =
      list === 'all'
        ? t('lists.all')
        : list === 'pending'
          ? t('lists.names.pending')
          : t(`badges.${list}`);
    const count = counts === null ? null : list === 'all' ? totalCount : (counts[list] ?? null);
    if (count === null) return { name, count, mark: '', label: name };

    const approx = list !== 'all' && doubtful.has(list);
    const spoken = approx ? t('lists.approx', { count }) : count.toLocaleString(i18n.language);
    return { name, count, mark: approx ? '≈' : '', label: `${name}, ${spoken}` };
  };
}

/** The full name of the open ready-made list, for the places where its parent is not in sight. */
export function useReadyMadeName(readyMade: ReadyMadeId | null): string | null {
  const { t } = useTranslation('results');
  return readyMade === null ? null : t(`lists.readyMade.name.${readyMade}`);
}

/** The name of what the selection shows: a ready-made list, one list, or "2 filters". */
export function useListName(
  filters: ReadonlySet<BadgeKey>,
  readyMadeName: string | null = null
): string {
  const { t } = useTranslation('results');
  const entry = useListEntry({ counts: null, totalCount: 0, truncated: 'not-applicable' });
  const openList = openListOf(filters);
  if (readyMadeName !== null) return readyMadeName;
  return openList === null ? t('lists.filters', { count: filters.size }) : entry(openList).name;
}
