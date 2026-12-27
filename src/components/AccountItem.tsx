import { BADGE_STYLES } from '@/constants/badge-styles';
import type { AccountBadges, BadgeKey, BadgeMap, DateZones } from '@/core/types';
import type { CleanupMarkState } from '@/lib/cleanup/marks-db';
import { pickDateLine, type FollowDateFormatter } from '@/lib/follow-dates';
import { ArrowUpRight, RotateCcw } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { ROW_GAP, ROW_HAIRLINE, ROW_PADDING, ROW_TILE } from '@/components/account-row-geometry';
import { NewTabHint } from '@/components/NewTabHint';
import { UsernameAvatar } from '@/components/UsernameAvatar';
import { MarkChip } from '@/components/cleanup/cleanup-ui';
import { LIST_VISUALS, type ListId } from '@/components/results/list-visuals';
import { buttonVariants } from '@/components/ui/button';
import { readyMadeList, type ReadyMadeId } from '@/lib/results/ready-made';
import { rowBadges, type RowRelation } from '@/lib/results/row-badges';
import { cn } from '@/lib/utils';

export interface AccountItemProps {
  account: AccountBadges;
  index: number;
  /** Position of the account in the file's columns (not in the filtered list). */
  accountIndex?: number;
  totalCount: number;
  /** The list these rows are of. What it already says about every row is not drawn. */
  openList?: ListId | null;
  /** The part of it they are of: the rows then show the date it is built on. */
  readyMade?: ReadyMadeId | null;
  onAccountClick?: (badges: string[]) => void;
  /** Arms the return question; the badges decide which Instagram actions it offers. */
  onProfileOpen?: (username: string, badges: BadgeMap, accountIndex?: number) => void;
  markState?: CleanupMarkState;
  /** Just marked into a hidden state: dimmed for a moment before the list drops it. */
  fading?: boolean;
  onUndoMark?: (username: string) => void;
  dateZones: DateZones | null;
  formatDate: FollowDateFormatter;
}

/** The date, or without one the relation in words; beside a date the words are for screen readers. */
function SecondLine({
  relation,
  dateText,
}: {
  relation: RowRelation | null;
  dateText: string | null;
}) {
  const { t } = useTranslation('results');
  if (!dateText && !relation) return null;
  const visual = relation ? LIST_VISUALS[relation] : null;

  return (
    <p className="mt-0.5 flex items-start gap-1.5 text-sm leading-5 text-muted-foreground">
      {visual && (
        <visual.icon
          data-slot="row-relation"
          size={16}
          aria-hidden="true"
          className={cn('mt-0.5 shrink-0', visual.colorClass)}
        />
      )}
      {relation && (
        <span className={dateText ? 'sr-only' : 'min-w-0'}>{t(`badges.${relation}`)}</span>
      )}
      {dateText && <span className="min-w-0">{dateText}</span>}
    </p>
  );
}

export const AccountItem = memo(function AccountItem({
  account,
  index,
  accountIndex,
  totalCount,
  openList,
  readyMade,
  onAccountClick,
  onProfileOpen,
  markState,
  fading = false,
  onUndoMark,
  dateZones,
  formatDate,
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

  const part = readyMade ? readyMadeList(readyMade) : null;
  const { relation, labels } = rowBadges(account.badges, openList, part?.badges);
  const hasLabels = labels.length > 0 || markState !== undefined;

  const line = dateZones ? pickDateLine(account.badges, dateZones, part?.date?.badge) : null;
  // No-break spaces: a sentence too long for one line breaks before the date, never inside it.
  const dateText = line
    ? t(`dates.${line.key}`, {
        date: formatDate(line.seconds, line.zone).replace(/\s/g, '\xa0'),
      })
    : null;

  const profileUrl = `https://instagram.com/${encodeURIComponent(account.username)}`;

  return (
    <div
      role="article"
      aria-posinset={index + 1}
      aria-setsize={totalCount}
      data-fading={fading || undefined}
      className={cn(
        index > 0 ? ROW_HAIRLINE : 'relative',
        'motion-safe:transition-opacity motion-safe:duration-700',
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
          'group flex items-center hover:bg-accent active:bg-accent transition-colors no-underline text-inherit',
          // Inside the row, over its hairline, and as round as the card, which clips its corners.
          'focus-visible:relative focus-visible:rounded-4xl focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring/80',
          ROW_PADDING,
          ROW_GAP,
          markState && 'min-w-0 flex-1 pe-1 md:pe-2'
        )}
      >
        <UsernameAvatar username={account.username} className={ROW_TILE} />
        <div className="flex min-w-0 flex-1 flex-col md:flex-row md:items-center md:gap-3">
          <div className="min-w-0 md:flex-1">
            {/* A handle is nobody's word to translate, and the one piece of the export this page shows. */}
            <span
              translate="no"
              className="block font-display text-base leading-[22px] font-bold text-foreground group-hover:text-primary-strong transition-colors md:text-lg md:leading-6"
            >
              {/* The box that truncates is left to right too, so a long handle keeps its start in RTL. */}
              <bdi translate="no" dir="ltr" className="inline-block max-w-full truncate align-top">
                @{account.username}
              </bdi>
            </span>
            <SecondLine relation={relation} dateText={dateText} />
          </div>
          {hasLabels && (
            <div
              data-slot="row-labels"
              className="mt-1.5 flex flex-wrap items-center gap-1.5 md:mt-0 md:max-w-[60%] md:shrink-0 md:justify-end"
            >
              {markState && <MarkChip state={markState} />}
              {labels.map(badge => (
                <span
                  key={badge}
                  className={cn(
                    'rounded-sm px-[9px] py-[3px] [font-size:13px] leading-[18px]',
                    BADGE_STYLES[badge],
                    'font-semibold'
                  )}
                >
                  {t(`badges.${badge}`)}
                </span>
              ))}
            </div>
          )}
        </div>
        <ArrowUpRight
          data-slot="row-arrow"
          size={16}
          aria-hidden="true"
          className="shrink-0 text-muted-foreground rtl:-scale-x-100"
        />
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
            'me-1.5 shrink-0 text-primary-strong md:me-4'
          )}
        >
          <RotateCcw aria-hidden="true" />
        </button>
      )}
    </div>
  );
});
