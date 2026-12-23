import { TrendingDown, UserPlus, Users, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { BadgeKey } from '@/core/types';
import type { CountsStatus } from '@/hooks/useAccountFiltering';

import { StatCard } from '../StatCard';

interface CardSpec {
  badge: BadgeKey;
  labelKey: 'stats.followers' | 'stats.following' | 'stats.unfollowed' | 'stats.notFollowing';
  icon: ReactNode;
  colorClass: string;
}

const CARDS: CardSpec[] = [
  {
    badge: 'followers',
    labelKey: 'stats.followers',
    icon: <UserPlus size={24} aria-hidden="true" />,
    colorClass: 'bg-emerald-500/10 text-emerald-500',
  },
  {
    badge: 'following',
    labelKey: 'stats.following',
    icon: <Users size={24} aria-hidden="true" />,
    colorClass: 'bg-blue-500/10 text-blue-500',
  },
  {
    badge: 'unfollowed',
    labelKey: 'stats.unfollowed',
    icon: <XCircle size={24} aria-hidden="true" />,
    colorClass: 'bg-rose-600/15 text-rose-600 dark:text-rose-400',
  },
  {
    badge: 'notFollowingBack',
    labelKey: 'stats.notFollowing',
    icon: <TrendingDown size={24} aria-hidden="true" />,
    colorClass: 'bg-rose-500/10 text-rose-500',
  },
];

interface ResultsStatCardsProps {
  filterCounts: Record<BadgeKey, number>;
  countsStatus: CountsStatus;
  filters: Set<BadgeKey>;
  onToggle: (badge: BadgeKey) => void;
  onRetry: () => void;
  /** The open list is not known yet, so a press could not be taken. */
  disabled: boolean;
}

/**
 * The four all-time counts. A count is passed only once it is the answer: `filterCounts`
 * starts as `{}`, and `{}[badge] || 0` used to paint four zeros for as long as the read took.
 */
export function ResultsStatCards({
  filterCounts,
  countsStatus,
  filters,
  onToggle,
  onRetry,
  disabled,
}: ResultsStatCardsProps) {
  const { t } = useTranslation('results');

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6">
      {CARDS.map(card => (
        <StatCard
          key={card.badge}
          icon={card.icon}
          label={t(card.labelKey)}
          hint={t(`filters.hints.${card.badge}`)}
          value={countsStatus === 'ready' ? (filterCounts[card.badge] ?? 0) : null}
          status={countsStatus}
          onRetry={onRetry}
          colorClass={card.colorClass}
          badgeType={card.badge}
          isActive={filters.has(card.badge)}
          onClick={onToggle}
          disabled={disabled}
        />
      ))}
    </div>
  );
}
