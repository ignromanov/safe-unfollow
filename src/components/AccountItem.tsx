import { BADGE_STYLES } from '@/constants/badge-styles';
import type { AccountBadges, BadgeKey, DateZones } from '@/core/types';
import type { CleanupMarkState } from '@/lib/cleanup/marks-db';
import { pickDateLine, type FollowDateFormatter } from '@/lib/follow-dates';
import { RotateCcw, User } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { NewTabHint } from '@/components/NewTabHint';

/** Invisible separator to wrap @username in translate="no" regardless of locale word order. */
const HANDLE_SLOT = String.fromCodePoint(0x2063);

const MARK_STATE_KEYS: Record<
  CleanupMarkState,
  'cleanup.actions.unfollowed' | 'cleanup.actions.keep' | 'cleanup.actions.accountGone'
> = {
  unfollowed: 'cleanup.actions.unfollowed',
  kept: 'cleanup.actions.keep',
  gone: 'cleanup.actions.accountGone',
};

const MARK_STATE_STYLES: Record<CleanupMarkState, string> = {
  unfollowed: 'border-primary/30 bg-primary/10 text-primary-strong',
  kept: 'border-border bg-muted text-foreground',
  gone: 'border-border bg-card text-muted-foreground',
};

function UndoRowLabel({ username, t }: { username: string; t: TFunction<'results'> }) {
  const [before = '', after = ''] = t('cleanup.queue.undo', { username: HANDLE_SLOT }).split(
    HANDLE_SLOT
  );
  const endsWithAt = before.endsWith('@');
  const cleanBefore = endsWithAt ? before.slice(0, -1) : before;

  return (
    <>
      {cleanBefore}
      <span translate="no" dir="ltr">
        {endsWithAt ? `@${username}` : username}
      </span>
      {after}
    </>
  );
}

export interface AccountItemProps {
  account: AccountBadges;
  index: number;
  totalCount: number;
  onAccountClick?: (badges: string[]) => void;
  onProfileOpen?: (username: string) => void;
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
    onProfileOpen?.(account.username);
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
              @{account.username}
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
          <span
            className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs font-semibold leading-none ${MARK_STATE_STYLES[markState]}`}
          >
            {t(MARK_STATE_KEYS[markState])}
          </span>
          {onUndoMark && (
            <button
              type="button"
              onClick={() => onUndoMark(account.username)}
              className="inline-flex min-h-11 min-w-0 cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-primary-strong transition-colors hover:border-primary/40 hover:bg-accent touch-manipulation focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/80"
            >
              <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="max-w-44 truncate">
                <UndoRowLabel username={account.username} t={t} />
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
});
