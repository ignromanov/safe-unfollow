import { CheckCircle2, ChevronUp, ExternalLink, Info, RotateCcw, X } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { NewTabHint } from '@/components/NewTabHint';
import { Button } from '@/components/ui/button';
import type { DateZones } from '@/core/types';
import type {
  CleanupAction,
  CleanupCountsByState,
  CleanupPlatformNotices,
  QueueCandidateItem,
} from '@/hooks/useCleanupQueue';
import type { DailyQuotaSnapshot } from '@/lib/cleanup/quota';
import { createFollowDateFormatter } from '@/lib/follow-dates';

import { DailyQuotaBar } from './DailyQuotaBar';

/** Invisible separator to split a localized sentence around the @username span. */
const HANDLE_SLOT = String.fromCodePoint(0x2063);

export interface CleanupQueueCardProps {
  isReady: boolean;
  queueTotal: number;
  queueProcessedCount: number;
  countsByState: CleanupCountsByState;
  currentCandidate: QueueCandidateItem | null;
  dateZones: DateZones | null;
  quota: DailyQuotaSnapshot;
  isExpanded: boolean;
  stoppedForToday: boolean;
  bypassQuotaGate?: boolean;
  lastMarkedUsername?: string | null;
  notices: CleanupPlatformNotices;
  onExpand: () => void;
  onCollapse: () => void;
  onOpenProfile: (username: string) => void;
  onAction: (username: string, action: CleanupAction) => void;
  onUndo: (username: string) => void;
  onUpgrade: () => void;
  onStopForToday: () => void;
  onResumeToday: () => void;
}

function ProgressTrack({ processed, total }: { processed: number; total: number }) {
  const percent = total > 0 ? Math.min(100, (processed / total) * 100) : 0;
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
      <span className="block h-full bg-primary" style={{ width: `${percent}%` }} />
    </div>
  );
}

function UndoLabel({ username }: { username: string }) {
  const { t } = useTranslation('results');
  const [before = '', after = ''] = t('cleanup.queue.undo', { username: HANDLE_SLOT }).split(
    HANDLE_SLOT
  );
  // If the template includes `@` right before the slot, keep `@` inside translate="no"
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

function DismissibleNotice({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  const { t } = useTranslation('results');
  return (
    <div className="flex items-start justify-between gap-2 rounded-xl border border-border bg-muted p-3 text-xs leading-relaxed text-foreground">
      <div className="flex items-start gap-2 min-w-0">
        <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span>{text}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t('cleanup.notices.dismiss')}
        className="-my-2 -me-2 inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground touch-manipulation focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/80"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

function AllCompleteCard({
  queueTotal,
  countsByState,
}: {
  queueTotal: number;
  countsByState: CleanupCountsByState;
}) {
  const { t } = useTranslation('results');
  const parts: string[] = [];
  if (countsByState.unfollowed > 0) {
    parts.push(t('cleanup.listBar.unfollowedCount', { count: countsByState.unfollowed }));
  }
  if (countsByState.kept > 0) {
    parts.push(t('cleanup.listBar.keptCount', { count: countsByState.kept }));
  }
  if (countsByState.gone > 0) {
    parts.push(t('cleanup.listBar.goneCount', { count: countsByState.gone }));
  }

  return (
    <section className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3 md:p-6">
      <div className="flex items-center gap-2">
        <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden="true" />
        <h2 className="font-display text-base font-bold text-foreground">
          {t('cleanup.allDone.title', { total: queueTotal })}
        </h2>
      </div>
      {parts.length > 0 && (
        <p className="text-sm text-muted-foreground tabular-nums">{parts.join(' · ')}</p>
      )}
      <ProgressTrack processed={queueTotal} total={queueTotal} />
      <p className="text-xs text-muted-foreground">{t('cleanup.disclosure')}</p>
    </section>
  );
}

function StoppedForTodayCard({
  queueTotal,
  queueProcessedCount,
  onResumeToday,
}: {
  queueTotal: number;
  queueProcessedCount: number;
  onResumeToday: () => void;
}) {
  const { t } = useTranslation('results');
  return (
    <section className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3 md:p-6">
      <h2 className="font-display text-base font-bold text-foreground">
        {t('cleanup.doneForToday.title')}
      </h2>
      <p className="text-sm text-muted-foreground tabular-nums">
        {t('cleanup.doneForToday.body', { processed: queueProcessedCount })}
      </p>
      <ProgressTrack processed={queueProcessedCount} total={queueTotal} />
      <div className="flex justify-start">
        <button
          type="button"
          onClick={onResumeToday}
          className="inline-flex min-h-11 cursor-pointer items-center rounded-xl px-1 text-sm font-medium text-primary-strong hover:underline touch-manipulation focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/80"
        >
          {t('cleanup.doneForToday.openQueue')}
        </button>
      </div>
    </section>
  );
}

function FreeQuotaReachedCard({
  quota,
  onUpgrade,
  onStopForToday,
}: {
  quota: DailyQuotaSnapshot;
  onUpgrade: () => void;
  onStopForToday: () => void;
}) {
  const { t } = useTranslation('results');
  return (
    <section className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-4 md:p-6">
      <div className="space-y-1.5 text-start">
        <h2 className="font-display text-base font-bold text-foreground tabular-nums">
          {t('cleanup.quotaReached.title', {
            used: quota.freeLimit,
            limit: quota.freeLimit,
          })}
        </h2>
        <p className="text-sm text-muted-foreground">{t('cleanup.quotaReached.body')}</p>
      </div>

      <div className="flex flex-col gap-2">
        <Button
          type="button"
          size="lg"
          onClick={onUpgrade}
          className="min-h-12 w-full rounded-2xl touch-manipulation"
        >
          {t('cleanup.quotaReached.continueToday')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="lg"
          onClick={onStopForToday}
          className="min-h-12 w-full rounded-2xl text-muted-foreground touch-manipulation"
        >
          {t('cleanup.quotaReached.comeBackTomorrow')}
        </Button>
      </div>

      {quota.isYoungAccount && (
        <div className="flex items-start gap-2 rounded-xl border border-border bg-muted p-3 text-xs leading-relaxed text-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>
            {t('cleanup.quota.youngAccountNotice', {
              pace: quota.recommendedPace,
              freeLimit: quota.freeLimit,
            })}
          </span>
        </div>
      )}
    </section>
  );
}

function CompactQueueCard({
  queueTotal,
  queueProcessedCount,
  quota,
  onExpand,
}: {
  queueTotal: number;
  queueProcessedCount: number;
  quota: DailyQuotaSnapshot;
  onExpand: () => void;
}) {
  const { t } = useTranslation('results');
  const statusText = quota.isPro
    ? t('cleanup.quota.recommendedPace')
    : t('cleanup.quota.freeLeft', { remaining: quota.freeRemaining });

  return (
    <section className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-4 md:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-base font-bold text-foreground">
          {t('cleanup.queue.heading')}
        </h2>
        <p className="text-sm text-muted-foreground tabular-nums">
          {t('cleanup.queue.compactSummary', {
            processed: queueProcessedCount,
            total: queueTotal,
            status: statusText,
          })}
        </p>
      </div>

      <DailyQuotaBar quota={quota} />

      <Button
        type="button"
        size="lg"
        onClick={onExpand}
        className="min-h-11 w-full rounded-2xl touch-manipulation"
      >
        {t('cleanup.queue.startButton')}
      </Button>
    </section>
  );
}

export function CleanupQueueCard({
  isReady,
  queueTotal,
  queueProcessedCount,
  countsByState,
  currentCandidate,
  dateZones,
  quota,
  isExpanded,
  stoppedForToday,
  bypassQuotaGate = false,
  lastMarkedUsername = null,
  notices,
  onExpand,
  onCollapse,
  onOpenProfile,
  onAction,
  onUndo,
  onUpgrade,
  onStopForToday,
  onResumeToday,
}: CleanupQueueCardProps) {
  const { t, i18n } = useTranslation('results');
  const formatDate = useMemo(() => createFollowDateFormatter(i18n.language), [i18n.language]);

  if (!isReady || queueTotal === 0) {
    return null;
  }

  if (currentCandidate === null) {
    return <AllCompleteCard queueTotal={queueTotal} countsByState={countsByState} />;
  }

  if (stoppedForToday) {
    return (
      <StoppedForTodayCard
        queueTotal={queueTotal}
        queueProcessedCount={queueProcessedCount}
        onResumeToday={onResumeToday}
      />
    );
  }

  if (!quota.isPro && quota.isFreeQuotaReached && !bypassQuotaGate) {
    return (
      <FreeQuotaReachedCard quota={quota} onUpgrade={onUpgrade} onStopForToday={onStopForToday} />
    );
  }

  if (!isExpanded) {
    return (
      <CompactQueueCard
        queueTotal={queueTotal}
        queueProcessedCount={queueProcessedCount}
        quota={quota}
        onExpand={onExpand}
      />
    );
  }

  const position = Math.min(queueTotal, queueProcessedCount + 1);
  const followingZone = dateZones?.following;
  const subline =
    currentCandidate.followedAtSeconds !== null && followingZone !== undefined
      ? t('cleanup.queue.followingSinceNotBack', {
          date: formatDate(currentCandidate.followedAtSeconds, followingZone),
        })
      : t('cleanup.queue.notFollowingBackOnly');

  const profileUrl = `https://instagram.com/${encodeURIComponent(currentCandidate.username)}`;

  return (
    <section className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-4 md:p-6">
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-base font-bold tabular-nums text-foreground">
          {t('cleanup.queue.position', { position, total: queueTotal })}
        </span>
        <button
          type="button"
          onClick={onCollapse}
          aria-expanded={true}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-xl px-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground touch-manipulation focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/80"
        >
          <span>{t('cleanup.queue.collapse')}</span>
          <ChevronUp className="size-4" aria-hidden="true" />
        </button>
      </div>

      <ProgressTrack processed={queueProcessedCount} total={queueTotal} />

      <DailyQuotaBar quota={quota} />

      <div className="space-y-1 py-2 text-start">
        <p translate="no" className="font-display text-lg font-bold break-all text-foreground">
          @{currentCandidate.username}
        </p>
        <p className="text-sm text-muted-foreground">{subline}</p>
      </div>

      <a
        href={profileUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => onOpenProfile(currentCandidate.username)}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-sm font-bold text-primary-foreground no-underline shadow-xs transition-all hover:bg-primary/90 active:scale-95 touch-manipulation focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/80"
      >
        <span>{t('cleanup.actions.openInInstagram')}</span>
        <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
        <NewTabHint />
      </a>

      <div className="grid grid-cols-3 gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => onAction(currentCandidate.username, 'unfollowed')}
          className="h-auto min-h-11 rounded-2xl px-2 py-2 text-xs leading-tight whitespace-normal touch-manipulation sm:h-auto sm:text-sm"
        >
          {t('cleanup.actions.unfollowed')}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => onAction(currentCandidate.username, 'kept')}
          className="h-auto min-h-11 rounded-2xl px-2 py-2 text-xs leading-tight whitespace-normal touch-manipulation sm:h-auto sm:text-sm"
        >
          {t('cleanup.actions.keep')}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => onAction(currentCandidate.username, 'later')}
          className="h-auto min-h-11 rounded-2xl px-2 py-2 text-xs leading-tight whitespace-normal touch-manipulation sm:h-auto sm:text-sm"
        >
          {t('cleanup.actions.later')}
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onAction(currentCandidate.username, 'gone')}
          className="inline-flex min-h-11 cursor-pointer items-center rounded-xl px-2 text-xs font-medium text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground touch-manipulation focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/80"
        >
          {t('cleanup.actions.accountGone')}
        </button>

        {lastMarkedUsername && (
          <button
            type="button"
            onClick={() => onUndo(lastMarkedUsername)}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-2 text-xs font-medium text-primary-strong hover:underline touch-manipulation focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/80"
          >
            <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
            <span>
              <UndoLabel username={lastMarkedUsername} />
            </span>
          </button>
        )}
      </div>

      {notices.showInAppBrowser && (
        <DismissibleNotice
          text={t('cleanup.notices.inAppBrowser')}
          onDismiss={notices.dismissInAppBrowser}
        />
      )}

      {notices.showIosStorage && (
        <DismissibleNotice
          text={t('cleanup.notices.iosStorage')}
          onDismiss={notices.dismissIosStorage}
        />
      )}

      <p className="text-xs leading-relaxed text-muted-foreground">{t('cleanup.disclosure')}</p>
    </section>
  );
}
