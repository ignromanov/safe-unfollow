import { BADGE_STYLES } from '@/constants/badge-styles';
import type { AccountBadges, BadgeKey, BadgeMap, DateZones } from '@/core/types';
import type { CleanupMarkState } from '@/lib/cleanup/marks-db';
import { pickDateLine, type FollowDateFormatter } from '@/lib/follow-dates';
import { RotateCcw, User } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { ROW_BODY } from '@/components/account-row-geometry';
import { NewTabHint } from '@/components/NewTabHint';
import { MarkChip } from '@/components/cleanup/cleanup-ui';
import { buttonVariants } from '@/components/ui/button';
import type { ListId } from '@/components/results/list-visuals';
import { cn } from '@/lib/utils';

/** Badges that everyone in a list has by its definition, besides the list's own. */
const IMPLIED_BADGES: Partial<Record<ListId, readonly BadgeKey[]>> = {
  notFollowingBack: ['following'],
  notFollowedBack: ['followers'],
  mutuals: ['following', 'followers'],
};

/** Whether the open list already says this about every row. */
function saidByList(openList: ListId | null | undefined, badge: BadgeKey): boolean {
  if (!openList) return false;
  return badge === openList || (IMPLIED_BADGES[openList]?.includes(badge) ?? false);
}

export interface AccountItemProps {
  account: AccountBadges;
  index: number;
  /** Position of the account in the file's columns (not in the filtered list). */
  accountIndex?: number;
  totalCount: number;
  /** The list these rows are of. Its own badge and those it implies would repeat in every row, so they are not drawn. */
  openList?: ListId | null;
  onAccountClick?: (badges: string[]) => void;
  /** Arms the return question; the badges decide which Instagram actions it offers. */
  onProfileOpen?: (username: string, badges: BadgeMap, accountIndex?: number) => void;
  markState?: CleanupMarkState;
  /** Just marked into a hidden state: dimmed for a moment before the list drops it. */
  fading?: boolean;
  onUndoMark?: (username: string) => void;
  dateZones: DateZones | null;
  formatDate: FollowDateFormatter;
  /** One empty line is kept on undated rows so a dated file never changes row height mid-scroll. */
  reserveDateLine: boolean;
}

export const AccountItem = memo(function AccountItem({
  account,
  index,
  accountIndex,
  totalCount,
  openList,
  onAccountClick,
  onProfileOpen,
  markState,
  fading = false,
  onUndoMark,
  dateZones,
  formatDate,
  reserveDateLine,
}: AccountItemProps) {
  const { t } = useTranslation('results');

  const handleClick = () => {
    onProfileOpen?.(account.username, account.badges, accountIndex);
    if (!onAccountClick) return;
    const activeBadges = (Object.entries(account.badges) as [BadgeKey, boolean][])
      .filter(([, active]) => active)
      .map(([key]) => key);
    onAccountClick(activeBadges);
  };

  const shownBadges = Object.entries(account.badges).filter(
    ([badgeKey, hasBadge]) => hasBadge && !saidByList(openList, badgeKey as BadgeKey)
  );
  const hasBadgeLine = shownBadges.length > 0 || markState !== undefined;

  const line = dateZones ? pickDateLine(account.badges, dateZones) : null;

  const profileUrl = `https://instagram.com/${encodeURIComponent(account.username)}`;

  return (
    <div
      role="article"
      aria-posinset={index + 1}
      aria-setsize={totalCount}
      data-fading={fading || undefined}
      className={cn(
        'border-b border-border last:border-0 motion-safe:transition-opacity motion-safe:duration-700',
        markState && 'flex items-center',
        fading && 'opacity-40'
      )}
    >
      <a
        href={profileUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleClick}
        className={cn(
          'group flex items-center justify-between py-4 md:py-6 hover:bg-accent active:bg-accent transition-colors no-underline text-inherit',
          markState ? 'min-w-0 flex-1 ps-5 pe-2 md:ps-8 md:pe-4' : 'px-5 md:px-8'
        )}
      >
        {/* Avatar + Info */}
        <div
          data-slot="row-body"
          className={cn(
            'flex items-center gap-4 md:gap-6 min-w-0 flex-grow',
            reserveDateLine ? ROW_BODY.dated : ROW_BODY.plain
          )}
        >
          <div className="w-11 h-11 md:w-16 md:h-16 shrink-0 rounded-2xl bg-muted flex items-center justify-center text-muted-foreground border border-border">
            <User size={24} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-grow">
            {/* A handle is nobody's word to translate, and the one piece of the export this page shows. */}
            <span
              translate="no"
              className={cn(
                'font-display font-bold text-base md:text-2xl truncate text-foreground leading-tight block group-hover:text-primary-strong transition-colors',
                hasBadgeLine && 'mb-1.5 md:mb-2'
              )}
            >
              <bdi translate="no" dir="ltr">
                @{account.username}
              </bdi>
            </span>
            {/* Horizontal Badge Scroll on Mobile */}
            {hasBadgeLine && (
              <div
                data-slot="row-badges"
                className="flex gap-1.5 md:gap-2 overflow-x-auto pb-1 no-scrollbar -mx-1 px-1"
              >
                {markState && <MarkChip state={markState} />}
                {shownBadges.map(([badgeKey]) => (
                  <span
                    key={badgeKey}
                    className={`shrink-0 text-xs uppercase tracking-wider font-black px-2.5 py-1 rounded-lg border leading-none ${
                      BADGE_STYLES[badgeKey] || 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {t(`badges.${badgeKey as BadgeKey}`)}
                  </span>
                ))}
              </div>
            )}
            {reserveDateLine && (
              <p className="mt-1 h-4 text-xs leading-4 truncate text-muted-foreground">
                {line
                  ? t(`dates.${line.key}`, { date: formatDate(line.seconds, line.zone) })
                  : null}
              </p>
            )}
          </div>
        </div>
        <NewTabHint />
      </a>
      {markState && onUndoMark && (
        <button
          type="button"
          onClick={() => onUndoMark(account.username)}
          aria-label={t('cleanup.queue.undo', { username: account.username })}
          title={t('cleanup.queue.undoShort')}
          className={cn(
            buttonVariants({ variant: 'ghost', size: 'icon' }),
            'me-3 shrink-0 text-primary-strong md:me-6'
          )}
        >
          <RotateCcw aria-hidden="true" />
        </button>
      )}
    </div>
  );
});
