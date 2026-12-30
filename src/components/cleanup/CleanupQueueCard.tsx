import { ChevronUp, ExternalLink, RotateCcw } from 'lucide-react';
import { useId, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { NewTabHint } from '@/components/NewTabHint';
import { UsernameAvatar } from '@/components/UsernameAvatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { BADGE_STYLES } from '@/constants/badge-styles';
import type { DateZones, RelationshipSkew } from '@/core/types';
import type {
  CleanupAction,
  CleanupCountsByState,
  CleanupPlatformNotices,
  QueueCandidateItem,
} from '@/hooks/useCleanupQueue';
import type { CleanupMarkState } from '@/lib/cleanup/marks-db';
import { queueAnswerOf, queueBadgeOf } from '@/lib/cleanup/queue-lists';
import type { DailyQuotaSnapshot } from '@/lib/cleanup/quota';
import { createFollowDateFormatter, type DateLineKey, type RowDateBadge } from '@/lib/follow-dates';
import type { ReadyMadeId } from '@/lib/results/ready-made';
import { cn } from '@/lib/utils';

import {
  AnswerButton,
  CardHeading,
  CleanupCard,
  CleanupNotice,
  Handle,
  MarkChip,
  SaveFailedMessage,
} from './cleanup-ui';
import {
  AllCompleteCard,
  CompactQueueCard,
  FreeQuotaReachedCard,
  PaceGateCard,
  StoppedForTodayCard,
} from './CleanupQueueStates';
import { DailyQuotaBar } from './DailyQuotaBar';

export interface LastMarked {
  username: string;
  state: CleanupMarkState;
}

export interface CleanupQueueCardProps {
  isReady: boolean;
  queueTotal: number;
  queueProcessedCount: number;
  countsByState: CleanupCountsByState;
  /** Marks in every list of this export: stopping for today stops them all. */
  markedTotal: number;
  currentCandidate: QueueCandidateItem | null;
  /** The ready-made list the queue goes through; `null` is the whole "Not following back". */
  list: ReadyMadeId | null;
  truncated: RelationshipSkew;
  dateZones: DateZones | null;
  quota: DailyQuotaSnapshot;
  isExpanded: boolean;
  stoppedForToday: boolean;
  /** The last answer could not be saved: it stays unmarked and the same account stays up. */
  saveFailed?: boolean;
  paceConfirmedToday?: boolean;
  lastMarked?: LastMarked | null;
  notices: CleanupPlatformNotices;
  onExpand: () => void;
  /** Absent on the queue's own page, where there is nothing to collapse into. */
  onCollapse?: () => void;
  onOpenProfile: (candidate: QueueCandidateItem) => void;
  onAction: (username: string, action: CleanupAction) => void;
  onUndo: (username: string) => void;
  onUpgrade: () => void;
  onStopForToday: () => void;
  onResumeToday: () => void;
  onConfirmAbovePace?: () => void;
  /** On the queue's own page the page heading names it; the card shows only the position. */
  hideHeading?: boolean;
}

/** After the first answer (`queueAnswerOf`), the same two everywhere. */
const OTHER_MAIN_ACTIONS = ['kept', 'later'] as const;
const QUIET_ACTIONS = ['blocked', 'gone'] as const;

const DATE_LINES: Record<RowDateBadge, DateLineKey> = {
  following: 'following',
  followers: 'followers',
  pending: 'requested',
  permanent: 'requested',
};

/** Confirms the last mark and offers to take it back. Polite live region: always mounted. */
function LastMarkedStatus({
  lastMarked,
  saveFailed,
  onUndo,
}: {
  lastMarked: LastMarked | null;
  saveFailed: boolean;
  onUndo: (username: string) => void;
}) {
  const { t } = useTranslation('results');
  return (
    <div role="status" aria-live="polite" aria-atomic="true">
      {saveFailed && <SaveFailedMessage />}
      {!saveFailed && lastMarked && (
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-muted py-1 ps-3 pe-1">
          <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-foreground">
            <span className="min-w-0 truncate font-medium">
              <Handle username={lastMarked.username} />
            </span>
            <MarkChip state={lastMarked.state} />
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onUndo(lastMarked.username)}
            aria-label={t('cleanup.queue.undo', { username: lastMarked.username })}
            className="text-primary-strong"
          >
            <RotateCcw aria-hidden="true" />
            {t('cleanup.queue.undoShort')}
          </Button>
        </div>
      )}
    </div>
  );
}

function CandidateIdentity({
  candidate,
  list,
  truncated,
  dateZones,
}: {
  candidate: QueueCandidateItem;
} & Pick<CleanupQueueCardProps, 'list' | 'truncated' | 'dateZones'>) {
  const { t, i18n } = useTranslation('results');
  const formatDate = useMemo(() => createFollowDateFormatter(i18n.language), [i18n.language]);
  const badge = queueBadgeOf(list, candidate.relation, truncated);
  const zone = dateZones?.[candidate.dateBadge];
  const since =
    candidate.dateSeconds !== null && zone !== undefined
      ? t(`dates.${DATE_LINES[candidate.dateBadge]}`, {
          date: formatDate(candidate.dateSeconds, zone),
        })
      : null;

  return (
    <div className="flex items-center gap-4">
      <UsernameAvatar username={candidate.username} className="size-12 shrink-0 rounded-2xl" />
      <div className="min-w-0 space-y-1.5">
        <p className="font-display text-xl leading-tight font-bold text-foreground [overflow-wrap:anywhere]">
          <Handle username={candidate.username} />
        </p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className={cn(
              'shrink-0 rounded-lg border px-2.5 py-1 text-xs leading-none font-black tracking-wider uppercase',
              BADGE_STYLES[badge]
            )}
          >
            {t(`badges.${badge}`)}
          </span>
          {since && <span className="text-xs text-muted-foreground">{since}</span>}
        </div>
      </div>
    </div>
  );
}

function ActiveQueueCard(props: CleanupQueueCardProps & { currentCandidate: QueueCandidateItem }) {
  const { t } = useTranslation('results');
  const headingId = useId();
  const identityRef = useRef<HTMLDivElement>(null);
  const { currentCandidate: candidate, notices, quota } = props;
  const mainActions = [queueAnswerOf(props.list, candidate.relation), ...OTHER_MAIN_ACTIONS];
  const position = Math.min(props.queueTotal, props.queueProcessedCount + 1);
  const profileUrl = `https://instagram.com/${encodeURIComponent(candidate.username)}`;

  // The buttons stay where they are while the account changes under them; moving focus to the
  // new account means a double tap or a held Enter cannot mark the next one by accident.
  const act = (action: CleanupAction) => {
    props.onAction(candidate.username, action);
    identityRef.current?.focus();
  };

  return (
    <CleanupCard labelledBy={props.hideHeading ? undefined : headingId}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          {!props.hideHeading && (
            <CardHeading id={headingId}>{t('cleanup.queue.heading')}</CardHeading>
          )}
          <p className="text-sm tabular-nums text-muted-foreground">
            {t('cleanup.queue.accountPosition', { current: position, total: props.queueTotal })}
          </p>
        </div>
        {props.onCollapse && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={props.onCollapse}
            className="text-muted-foreground"
          >
            {t('cleanup.queue.collapse')}
            <ChevronUp aria-hidden="true" />
          </Button>
        )}
      </div>

      {notices.showInAppBrowser && (
        <CleanupNotice onDismiss={notices.dismissInAppBrowser}>
          {t('cleanup.notices.inAppBrowser')}
        </CleanupNotice>
      )}
      {notices.showIosStorage && (
        <CleanupNotice onDismiss={notices.dismissIosStorage}>
          {t('cleanup.notices.iosStorage')}
        </CleanupNotice>
      )}

      <LastMarkedStatus
        lastMarked={props.lastMarked ?? null}
        saveFailed={props.saveFailed ?? false}
        onUndo={props.onUndo}
      />

      <div ref={identityRef} tabIndex={-1} className="rounded-2xl outline-none">
        <CandidateIdentity
          candidate={candidate}
          list={props.list}
          truncated={props.truncated}
          dateZones={props.dateZones}
        />
      </div>

      <a
        href={profileUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => props.onOpenProfile(candidate)}
        className={cn(buttonVariants({ size: 'lg' }), 'w-full no-underline')}
      >
        {t('cleanup.actions.openInInstagram')}
        <ExternalLink aria-hidden="true" />
        <NewTabHint />
      </a>

      <div className="grid grid-cols-3 gap-2">
        {mainActions.map(action => (
          <AnswerButton
            key={action}
            action={action}
            onClick={() => act(action)}
            stacked
            className="px-1.5 text-xs"
          />
        ))}
      </div>

      <div className="-mt-1 grid grid-cols-2 gap-2">
        {QUIET_ACTIONS.map(action => (
          <AnswerButton
            key={action}
            action={action}
            size="sm"
            stacked
            onClick={() => act(action)}
          />
        ))}
      </div>

      <div className="space-y-3 border-t border-border pt-4">
        <DailyQuotaBar quota={quota} variant="inline" />
        <p className="text-xs leading-relaxed text-muted-foreground">{t('cleanup.disclosure')}</p>
      </div>
    </CleanupCard>
  );
}

export function CleanupQueueCard(props: CleanupQueueCardProps) {
  const { isReady, queueTotal, currentCandidate, quota } = props;

  if (!isReady || queueTotal === 0) return null;

  if (currentCandidate === null) {
    return <AllCompleteCard queueTotal={queueTotal} countsByState={props.countsByState} />;
  }

  if (props.stoppedForToday) {
    return (
      <StoppedForTodayCard markedTotal={props.markedTotal} onResumeToday={props.onResumeToday} />
    );
  }

  if (!quota.isPro && quota.isFreeQuotaReached) {
    return (
      <FreeQuotaReachedCard
        quota={quota}
        onUpgrade={props.onUpgrade}
        onStopForToday={props.onStopForToday}
      />
    );
  }

  if (quota.isPro && quota.isAtOrAbovePace && !props.paceConfirmedToday) {
    return (
      <PaceGateCard
        quota={quota}
        onStopForToday={props.onStopForToday}
        onContinueAnyway={props.onConfirmAbovePace ?? (() => {})}
      />
    );
  }

  if (!props.isExpanded) {
    return (
      <CompactQueueCard
        queueTotal={queueTotal}
        queueProcessedCount={props.queueProcessedCount}
        quota={quota}
        onExpand={props.onExpand}
      />
    );
  }

  return <ActiveQueueCard {...props} currentCandidate={currentCandidate} />;
}
