import { BellOff, Check, Eraser, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { ExportSheet } from '@/components/export/ExportSheet';
import { OfficialVersionLink } from '@/components/pro/OfficialVersionLink';
import { WrapButton } from '@/components/ui/wrap-button';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type {
  CleanupAction,
  CleanupTriggerSource,
  PendingReturnTarget,
} from '@/hooks/useCleanupQueue';
import { instagramActionsFor } from '@/lib/cleanup/actions';
import type { CleanupMarkState } from '@/lib/cleanup/marks-db';
import { isQuotaAction, type DailyQuotaSnapshot } from '@/lib/cleanup/quota';
import { isKeyless } from '@/lib/pro/edition';
import { cn } from '@/lib/utils';

import {
  AnswerButton,
  HandleText,
  InlineIconLabel,
  MarkChip,
  SaveFailedMessage,
} from './cleanup-ui';

export interface CleanupReturnSheetProps {
  pendingReturn: PendingReturnTarget | null;
  /** The mark this account already carries; changes the question to "anything new?". */
  currentMark?: CleanupMarkState | null;
  quota: DailyQuotaSnapshot;
  /** The last answer could not be saved: the question stays open. */
  saveFailed?: boolean;
  onAction: (username: string, action: CleanupAction, source: CleanupTriggerSource) => void;
  onDismiss: () => void;
  /** Opens Pro: the free daily limit is reached and an Instagram action was chosen. */
  onUpgrade: () => void;
  /** Stop asking after profiles opened from the list, until tomorrow. */
  onPause: () => void;
  /** Deletes the mark this account carries, as the list row's Undo does. */
  onRemoveMark?: (username: string) => void;
}

function useQuotaCaption(quota: DailyQuotaSnapshot, locked: boolean): string {
  const { t } = useTranslation('results');
  if (quota.isPro) {
    return `${t('cleanup.quota.usedToday', { used: quota.usedToday })} · ${t('cleanup.quota.paceHint', { pace: quota.recommendedPace })}`;
  }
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

/** One quiet line, not a section: the reader came here to answer, not to configure. */
function PauseLink({ onPause }: { onPause: () => void }) {
  const { t } = useTranslation('results');
  return (
    <WrapButton
      type="button"
      variant="ghost"
      size="sm"
      onClick={onPause}
      className="-mt-2 self-center text-xs font-medium text-muted-foreground hover:text-foreground"
    >
      <BellOff aria-hidden="true" />
      {t('cleanup.returnSheet.pauseToday')}
    </WrapButton>
  );
}

/**
 * "What did you do with @name?" after the reader comes back from a profile.
 *
 * Answers follow the relationship (unfollow someone you follow, remove a follower, follow
 * someone you don't), then Keep and Later, then the rare ones (Blocked, Account gone). Each mark
 * answer wears its mark's colour. The four Instagram actions spend the daily limit: once a free
 * reader has used it, they are shown locked behind Pro and a press opens Pro instead of saving.
 *
 * An account that already carries a mark gets a different question: "Anything new with @name?",
 * its current mark beside it, the other answers to change it, and **Nothing changed** in place of
 * Later. Profiles opened from the list can be paused until tomorrow; the queue always asks.
 */
export function CleanupReturnSheet({
  pendingReturn,
  currentMark = null,
  quota,
  saveFailed = false,
  onAction,
  onDismiss,
  onUpgrade,
  onPause,
  onRemoveMark,
}: CleanupReturnSheetProps) {
  const { t } = useTranslation('results');
  const locked = !quota.isPro && quota.isFreeQuotaReached;
  const caption = useQuotaCaption(quota, locked);

  if (pendingReturn === null) return null;

  const { username, source, relation } = pendingReturn;
  const marked = currentMark !== null;
  const other = (action: CleanupAction) => action !== currentMark;
  const instagramActions = instagramActionsFor(relation).filter(other);
  const quietActions = (['blocked', 'gone'] as const).filter(other);
  const answer = (action: CleanupAction) => onAction(username, action, source);
  const limited = (action: CleanupAction) =>
    locked && isQuotaAction(action) ? onUpgrade : () => answer(action);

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
            <HandleText
              text={t(marked ? 'cleanup.returnSheet.titleMarked' : 'cleanup.returnSheet.title', {
                username,
              })}
            />
          </DialogTitle>
          {currentMark !== null && (
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              {t('cleanup.returnSheet.markedNow')}
              <MarkChip state={currentMark} />
            </p>
          )}
          <DialogDescription className="text-sm leading-relaxed tabular-nums">
            {caption}
          </DialogDescription>
        </DialogHeader>

        <div role="status" aria-live="polite" aria-atomic="true">
          {saveFailed && <SaveFailedMessage />}
        </div>

        {locked && isKeyless() && <OfficialVersionLink className="w-full" />}
        {locked && !isKeyless() && (
          <WrapButton type="button" size="lg" onClick={onUpgrade} className="w-full">
            <Sparkles aria-hidden="true" />
            {t('cleanup.quotaReached.continueToday')}
          </WrapButton>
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
            {other('kept') && (
              <AnswerButton action="kept" size="lg" onClick={() => answer('kept')} />
            )}
            {marked ? (
              <WrapButton
                type="button"
                variant="outline"
                size="lg"
                onClick={onDismiss}
                data-answer="unchanged"
                className={cn('bg-card', !other('kept') && 'col-span-2')}
              >
                <InlineIconLabel
                  icon={<Check aria-hidden="true" className="text-muted-foreground" />}
                >
                  {t('cleanup.returnSheet.noChange')}
                </InlineIconLabel>
              </WrapButton>
            ) : (
              <AnswerButton action="later" size="lg" onClick={() => answer('later')} />
            )}
          </div>

          <div
            className={cn('grid gap-2', quietActions.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}
          >
            {quietActions.map(action => (
              <AnswerButton
                key={action}
                action={action}
                size="sm"
                locked={locked && isQuotaAction(action)}
                onClick={limited(action)}
              />
            ))}
          </div>
        </div>

        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          {t('cleanup.disclosure')}
        </p>

        {marked && onRemoveMark && (
          <WrapButton
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onRemoveMark(username)}
            data-answer="remove-mark"
            className="-mt-2 self-center text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <Eraser aria-hidden="true" />
            {t('cleanup.returnSheet.removeMark')}
          </WrapButton>
        )}

        {source === 'list' && <PauseLink onPause={onPause} />}
      </div>
    </ExportSheet>
  );
}
