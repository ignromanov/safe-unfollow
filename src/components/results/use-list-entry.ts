import { useTranslation } from 'react-i18next';
import { badgesAffectedByTruncation } from '@/core/badges';
import type { BadgeKey, RelationshipSkew } from '@/core/types';
import type { ListId } from './list-visuals';

export interface ListPickerProps {
  openList: ListId | null;
  /** `null`: not read or failed, so no numbers are shown. */
  counts: Record<BadgeKey, number> | null;
  totalCount: number;
  truncated: RelationshipSkew;
  onChoose: (list: ListId) => void;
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
