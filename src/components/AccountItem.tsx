import { BADGE_STYLES } from '@/constants/badge-styles';
import type { AccountBadges, BadgeKey, BadgeMap, DateZones } from '@/core/types';
import type { CleanupMarkState } from '@/lib/cleanup/marks-db';
import { pickDateLine, type FollowDateFormatter } from '@/lib/follow-dates';
import { RotateCcw, User } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { NewTabHint } from '@/components/NewTabHint';
import { MarkChip } from '@/components/cleanup/cleanup-ui';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface AccountItemProps {
  account: AccountBadges;
  index: number;
  totalCount: number;
  onAccountClick?: (badges: string[]) => void;
  /** Arms the return question; the badges decide which Instagram actions it offers. */
  onProfileOpen?: (username: string, badges: BadgeMap) => void;
  markState?: CleanupMarkState;
  onUndoMark?: (username: string) => void;
  dateZones: DateZones | null;
  formatDate: FollowDateFormatter;
  /** One empty line is kept on undated rows so a dated file never changes row height mid-scroll. */
  reserveDateLine: boolean;
}

export const AccountItem = memo(function AccountItem({
  account,
  index,
  totalCount,
  onAccountClick,
  onProfileOpen,
  markState,
  onUndoMark,
  dateZones,
  formatDate,
  reserveDateLine,
}: AccountItemProps) {
  const { t } = useTranslation('results');

  const handleClick = () => {
    onProfileOpen?.(account.username, account.badges);
    if (!onAccountClick) return;
    const activeBadges = (Object.entries(account.badges) as [BadgeKey, boolean][])
      .filter(([, active]) => active)
      .map(([key]) => key);
    onAccountClick(activeBadges);
  };

  const line = dateZones ? pickDateLine(account.badges, dateZones) : null;

  const profileUrl = `https://instagram.com/${encodeURIComponent(account.username)}`;

  return (
    <div
      role="article"
      aria-posinset={index + 1}
      aria-setsize={totalCount}
      className={
        markState
          ? 'flex flex-col items-stretch border-b border-border last:border-0 sm:flex-row sm:items-center'
          : 'border-b border-border last:border-0'
      }
    >
      <a
        href={profileUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleClick}
        className={
          markState
            ? 'group flex w-full min-w-0 items-center justify-between ps-5 pe-5 pt-4 pb-2 sm:w-auto sm:flex-grow sm:pe-3 sm:py-4 md:ps-8 md:pe-4 md:py-6 hover:bg-accent active:bg-accent transition-colors no-underline text-inherit'
            : 'group flex items-center justify-between px-5 md:px-8 py-4 md:py-6 hover:bg-accent active:bg-accent transition-colors no-underline text-inherit'
        }
      >
        {/* Avatar + Info */}
        <div className="flex items-center gap-4 md:gap-6 min-w-0 flex-grow">
          <div className="w-11 h-11 md:w-16 md:h-16 shrink-0 rounded-2xl bg-muted flex items-center justify-center text-muted-foreground border border-border">
            <User size={24} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-grow">
            {/* A handle is nobody's word to translate, and the one piece of the export this page shows. */}
            <span
              translate="no"
              className="font-display font-bold text-base md:text-2xl truncate text-foreground mb-1.5 md:mb-2 leading-tight block group-hover:text-primary-strong transition-colors"
            >
              <bdi translate="no" dir="ltr">
                @{account.username}
              </bdi>
            </span>
            {/* Horizontal Badge Scroll on Mobile */}
            <div className="flex gap-1.5 md:gap-2 overflow-x-auto pb-1 no-scrollbar -mx-1 px-1">
              {Object.entries(account.badges)
                .filter(([, hasBadge]) => hasBadge)
                .map(([badgeKey]) => (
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
      {markState && (
        <div className="flex shrink-0 items-center justify-between gap-2 px-5 pb-3 sm:justify-end sm:py-0 sm:ps-0 sm:pe-6 md:pe-8">
          <MarkChip state={markState} />
          {onUndoMark && (
            <button
              type="button"
              onClick={() => onUndoMark(account.username)}
              aria-label={t('cleanup.queue.undo', { username: account.username })}
              className={cn(
                buttonVariants({ variant: 'ghost', size: 'sm' }),
                'font-semibold text-primary-strong'
              )}
            >
              <RotateCcw aria-hidden="true" />
              {t('cleanup.queue.undoShort')}
            </button>
          )}
        </div>
      )}
    </div>
  );
});
