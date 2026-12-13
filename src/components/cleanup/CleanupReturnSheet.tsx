import { useTranslation } from 'react-i18next';

import { ExportSheet } from '@/components/export/ExportSheet';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type {
  CleanupAction,
  CleanupTriggerSource,
  PendingReturnTarget,
} from '@/hooks/useCleanupQueue';
import type { DailyQuotaSnapshot } from '@/lib/cleanup/quota';

/** Invisible separator to wrap @username in translate="no" regardless of word order. */
const HANDLE_SLOT = String.fromCodePoint(0x2063);

export interface CleanupReturnSheetProps {
  pendingReturn: PendingReturnTarget | null;
  quota: DailyQuotaSnapshot;
  onAction: (username: string, action: CleanupAction, source: CleanupTriggerSource) => void;
  onDismiss: () => void;
}

function ReturnTitle({ username }: { username: string }) {
  const { t } = useTranslation('results');
  const [before = '', after = ''] = t('cleanup.returnSheet.title', { username: HANDLE_SLOT }).split(
    HANDLE_SLOT
  );
  const endsWithAt = before.endsWith('@');
  const cleanBefore = endsWithAt ? before.slice(0, -1) : before;

  return (
    <>
      {cleanBefore}
      <span translate="no" dir="ltr" className="break-all">
        {endsWithAt ? `@${username}` : username}
      </span>
      {after}
    </>
  );
}

export function CleanupReturnSheet({
  pendingReturn,
  quota,
  onAction,
  onDismiss,
}: CleanupReturnSheetProps) {
  const { t } = useTranslation('results');

  if (pendingReturn === null) {
    return null;
  }

  const quotaCaption = quota.isPro
    ? t('cleanup.returnSheet.quotaPro', {
        used: quota.usedToday,
        pace: quota.recommendedPace,
      })
    : quota.isFreeQuotaReached
      ? t('cleanup.returnSheet.quotaReached', {
          used: quota.freeLimit,
          limit: quota.freeLimit,
        })
      : t('cleanup.returnSheet.quotaFree', {
          used: quota.usedToday,
          pace: quota.recommendedPace,
          remaining: quota.freeRemaining,
        });

  return (
    <ExportSheet
      open={true}
      onOpenChange={open => {
        if (!open) onDismiss();
      }}
    >
      <div className="flex flex-col gap-4">
        <div
          className="mx-auto -mt-2 h-1 w-9 rounded-full bg-border sm:hidden"
          aria-hidden="true"
        />

        <DialogHeader className="pe-8 text-start">
          <DialogTitle className="font-display text-lg font-bold leading-snug text-foreground">
            <ReturnTitle username={pendingReturn.username} />
          </DialogTitle>
          <DialogDescription className="text-sm tabular-nums text-muted-foreground">
            {quotaCaption}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <Button
            type="button"
            size="lg"
            onClick={() => onAction(pendingReturn.username, 'unfollowed', pendingReturn.source)}
            className="min-h-12 w-full rounded-2xl touch-manipulation"
          >
            {t('cleanup.actions.unfollowed')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => onAction(pendingReturn.username, 'kept', pendingReturn.source)}
            className="min-h-12 w-full rounded-2xl touch-manipulation"
          >
            {t('cleanup.actions.keep')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="lg"
            onClick={() => onAction(pendingReturn.username, 'later', pendingReturn.source)}
            className="min-h-12 w-full rounded-2xl text-muted-foreground touch-manipulation"
          >
            {t('cleanup.actions.later')}
          </Button>
          <button
            type="button"
            onClick={() => onAction(pendingReturn.username, 'gone', pendingReturn.source)}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center self-center rounded-xl px-3 text-xs font-medium text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground touch-manipulation focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/80"
          >
            {t('cleanup.actions.accountGone')}
          </button>
        </div>

        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          {t('cleanup.disclosure')}
        </p>
      </div>
    </ExportSheet>
  );
}
