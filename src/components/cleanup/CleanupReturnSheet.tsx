import { useTranslation } from 'react-i18next';

import { ExportSheet } from '@/components/export/ExportSheet';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type {
  CleanupAction,
  CleanupTriggerSource,
  PendingReturnTarget,
} from '@/hooks/useCleanupQueue';
import { instagramActionsFor } from '@/lib/cleanup/actions';
import type { DailyQuotaSnapshot } from '@/lib/cleanup/quota';

import { ACTION_ICONS, ACTION_LABEL_KEYS } from './cleanup-copy';
import { HandleText } from './cleanup-ui';

export interface CleanupReturnSheetProps {
  pendingReturn: PendingReturnTarget | null;
  quota: DailyQuotaSnapshot;
  onAction: (username: string, action: CleanupAction, source: CleanupTriggerSource) => void;
  onDismiss: () => void;
}

function useQuotaCaption(quota: DailyQuotaSnapshot): string {
  const { t } = useTranslation('results');
  if (quota.isPro) {
    return `${t('cleanup.quota.usedOfPace', { used: quota.usedToday, pace: quota.recommendedPace })} · ${t('cleanup.quota.proNoCap')}`;
  }
  if (quota.isFreeQuotaReached) {
    return t('cleanup.returnSheet.quotaReached', {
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

/**
 * "What did you do with @name?" after the reader comes back from a profile. It offers only
 * what Instagram lets you do with that account (unfollow someone you follow, remove a follower,
 * follow someone you don't), then the decisions (keep, later), then the rare ones (blocked, gone).
 * Every answer is recorded: the daily pace gates the queue, never the record.
 */
export function CleanupReturnSheet({
  pendingReturn,
  quota,
  onAction,
  onDismiss,
}: CleanupReturnSheetProps) {
  const { t } = useTranslation('results');
  const quotaCaption = useQuotaCaption(quota);

  if (pendingReturn === null) return null;

  const { username, source, relation } = pendingReturn;
  const instagramActions = instagramActionsFor(relation);
  const answer = (action: CleanupAction) => onAction(username, action, source);
  const showsQuota = relation.following;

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
            {showsQuota ? quotaCaption : t('cleanup.disclosure')}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          {instagramActions.map(action => {
            const Icon = ACTION_ICONS[action];
            return (
              <Button
                key={action}
                type="button"
                size="lg"
                variant={instagramActions.length === 1 ? 'default' : 'outline'}
                onClick={() => answer(action)}
                className="w-full"
              >
                <Icon aria-hidden="true" />
                {t(ACTION_LABEL_KEYS[action])}
              </Button>
            );
          })}

          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" size="lg" onClick={() => answer('kept')}>
              {t(ACTION_LABEL_KEYS.kept)}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="lg"
              onClick={() => answer('later')}
              className="text-muted-foreground"
            >
              {t(ACTION_LABEL_KEYS.later)}
            </Button>
          </div>

          <div className="flex flex-wrap justify-center gap-1">
            {(['blocked', 'gone'] as const).map(action => {
              const Icon = ACTION_ICONS[action];
              return (
                <Button
                  key={action}
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => answer(action)}
                  className="font-medium text-muted-foreground"
                >
                  <Icon aria-hidden="true" />
                  {t(ACTION_LABEL_KEYS[action])}
                </Button>
              );
            })}
          </div>
        </div>

        {showsQuota && (
          <p className="text-center text-xs leading-relaxed text-muted-foreground">
            {t('cleanup.disclosure')}
          </p>
        )}
      </div>
    </ExportSheet>
  );
}
