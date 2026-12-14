import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { ExportSheet } from '@/components/export/ExportSheet';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type {
  AskPause,
  CleanupAction,
  CleanupTriggerSource,
  PendingReturnTarget,
} from '@/hooks/useCleanupQueue';
import { instagramActionsFor } from '@/lib/cleanup/actions';
import type { DailyQuotaSnapshot } from '@/lib/cleanup/quota';

import { AnswerButton, HandleText } from './cleanup-ui';

export interface CleanupReturnSheetProps {
  pendingReturn: PendingReturnTarget | null;
  quota: DailyQuotaSnapshot;
  onAction: (username: string, action: CleanupAction, source: CleanupTriggerSource) => void;
  onDismiss: () => void;
  /** Opens Pro: the free daily limit is reached and an Instagram action was chosen. */
  onUpgrade: () => void;
  /** Stop asking after profiles opened from the list. */
  onPause: (pause: Exclude<AskPause, 'none'>) => void;
}

function useQuotaCaption(quota: DailyQuotaSnapshot, locked: boolean): string {
  const { t } = useTranslation('results');
  const used = t('cleanup.quota.usedOfPace', {
    used: quota.usedToday,
    pace: quota.recommendedPace,
  });
  if (quota.isPro) return `${used} · ${t('cleanup.quota.proNoCap')}`;
  if (locked) {
    return t('cleanup.returnSheet.limitReached', {
      used: quota.freeLimit,
      limit: quota.freeLimit,
    });
  }
  return t('cleanup.returnSheet.quotaFree', {
    used: quota.usedToday,
    pace: quota.recommendedPace,
    remaining: quota.freeRemaining,
  });
}

function PauseRow({ onPause }: { onPause: CleanupReturnSheetProps['onPause'] }) {
  const { t } = useTranslation('results');
  return (
    <div className="flex flex-col items-center gap-1 border-t border-border pt-3 text-center">
      <p className="text-xs text-muted-foreground">{t('cleanup.returnSheet.pauseLabel')}</p>
      <div className="flex flex-wrap justify-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onPause('today')}
          className="font-medium text-primary-strong"
        >
          {t('cleanup.returnSheet.pauseToday')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onPause('always')}
          className="font-medium text-primary-strong"
        >
          {t('cleanup.returnSheet.pauseAlways')}
        </Button>
      </div>
    </div>
  );
}

/**
 * "What did you do with @name?" after the reader comes back from a profile.
 *
 * Answers follow the relationship (unfollow someone you follow, remove a follower, follow
 * someone you don't), then Keep and Later, then the rare ones (Blocked, Account gone). Each mark
 * answer wears its mark's colour. The four Instagram actions spend the daily limit: once a free
 * reader has used it, they are shown locked behind Pro and a press opens Pro instead of saving.
 * Profiles opened from the list can be paused; the queue always asks.
 */
export function CleanupReturnSheet({
  pendingReturn,
  quota,
  onAction,
  onDismiss,
  onUpgrade,
  onPause,
}: CleanupReturnSheetProps) {
  const { t } = useTranslation('results');
  const locked = !quota.isPro && quota.isFreeQuotaReached;
  const caption = useQuotaCaption(quota, locked);

  if (pendingReturn === null) return null;

  const { username, source, relation } = pendingReturn;
  const instagramActions = instagramActionsFor(relation);
  const answer = (action: CleanupAction) => onAction(username, action, source);
  const limited = (action: CleanupAction) => (locked ? onUpgrade : () => answer(action));

  return (
    <ExportSheet
      open={true}
      focusSheetOnOpen
      onOpenChange={open => {
        if (!open) onDismiss();
      }}
    >
      <div className="flex flex-col gap-5">
        <DialogHeader className="gap-1.5 pe-8 text-start">
          <DialogTitle className="font-display text-xl leading-7 font-extrabold [overflow-wrap:anywhere]">
            <HandleText text={t('cleanup.returnSheet.title', { username })} />
          </DialogTitle>
          <DialogDescription className="text-sm leading-relaxed tabular-nums">
            {caption}
          </DialogDescription>
        </DialogHeader>

        {locked && (
          <Button type="button" size="lg" onClick={onUpgrade} className="w-full">
            <Sparkles aria-hidden="true" />
            {t('cleanup.quotaReached.continueToday')}
          </Button>
        )}

        <div className="flex flex-col gap-2">
          {instagramActions.map(action => (
            <AnswerButton
              key={action}
              action={action}
              size="lg"
              locked={locked}
              onClick={limited(action)}
              className="w-full"
            />
          ))}

          <div className="grid grid-cols-2 gap-2">
            <AnswerButton action="kept" size="lg" onClick={() => answer('kept')} />
            <AnswerButton action="later" size="lg" onClick={() => answer('later')} />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <AnswerButton action="blocked" size="sm" locked={locked} onClick={limited('blocked')} />
            <AnswerButton action="gone" size="sm" onClick={() => answer('gone')} />
          </div>
        </div>

        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          {t('cleanup.disclosure')}
        </p>

        {source === 'list' && <PauseRow onPause={onPause} />}
      </div>
    </ExportSheet>
  );
}
