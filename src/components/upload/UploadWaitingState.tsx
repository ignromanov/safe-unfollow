import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { analytics } from '@/lib/analytics';
import { openCalendarReminder } from '@/lib/calendar-reminder';
import { shareUploadLink, type ShareResult } from '@/lib/share-link';
import { cn } from '@/lib/utils';

interface UploadWaitingStateProps {
  /** `returned`: the request was made on an earlier visit, so the file may be ready. */
  variant: 'waiting' | 'returned';
  uploadUrl: string;
  isTouch: boolean;
  onUploadNow: () => void;
  onShowSteps: () => void;
  onHide: () => void;
}

const BUTTON_CLASS =
  'inline-flex min-h-12 cursor-pointer touch-manipulation items-center justify-center rounded-2xl px-6 py-3 text-center text-sm font-bold transition-all active:scale-95';
const FILLED_CLASS = cn(BUTTON_CLASS, 'bg-primary text-primary-foreground shadow-lg');
const BORDERED_CLASS = cn(
  BUTTON_CLASS,
  'border border-border bg-card text-primary-strong hover:bg-accent'
);
const TEXT_CLASS =
  'inline-flex min-h-11 cursor-pointer touch-manipulation items-center justify-center px-2 text-center text-xs font-semibold text-primary-strong underline underline-offset-2 hover:text-primary-strong/80';

/**
 * Where the file will appear and how to get it back here. A block on the page and not a dialog:
 * it must never stand between a reader who has the file and the picker.
 */
export function UploadWaitingState({
  variant,
  uploadUrl,
  isTouch,
  onUploadNow,
  onShowSteps,
  onHide,
}: UploadWaitingStateProps) {
  const { t } = useTranslation('upload');
  const [sent, setSent] = useState<ShareResult | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const isReturned = variant === 'returned';

  // This variant appears as the answer to a tap, and on a phone the tapped link sits far below
  // it. A returner did not ask for the block, so their page stays where it is.
  useEffect(() => {
    if (!isReturned) sectionRef.current?.scrollIntoView({ block: 'start' });
  }, [isReturned]);

  const sendLink = async () => {
    const result = await shareUploadLink(uploadUrl, isTouch);
    setSent(result);
    if (result === 'shared') analytics.uploadLinkSend('share');
    if (result === 'copied') analytics.uploadLinkSend('copy');
  };

  const uploadButton = (
    <button
      type="button"
      onClick={onUploadNow}
      className={isReturned ? FILLED_CLASS : BORDERED_CLASS}
    >
      {t('request.upload')}
    </button>
  );

  return (
    <section
      ref={sectionRef}
      // The margin keeps the sticky site header off the title when the block scrolls into view.
      className="flex scroll-mt-24 flex-col gap-4 rounded-3xl border border-primary/30 bg-primary/5 p-5"
    >
      <div className="flex flex-col gap-2 text-sm leading-relaxed text-muted-foreground">
        {/* h2: the page's h1 stands above, the steps' h2 below. */}
        <h2 className="font-display text-base font-bold text-foreground">
          {t(isReturned ? 'request.titleReturned' : 'request.title')}
        </h2>
        {!isReturned && <p>{t('request.duration')}</p>}
        <p className="text-foreground">{t('request.where')}</p>
        <p>{t('request.password')}</p>
        {!isReturned && <p>{t('request.email')}</p>}
        {!isReturned && isTouch && <p>{t('request.phone')}</p>}
        {isTouch && <p>{t('request.findFile')}</p>}
      </div>

      <div className="flex flex-col gap-2">
        {isReturned ? (
          uploadButton
        ) : (
          <>
            <button type="button" onClick={() => void sendLink()} className={FILLED_CLASS}>
              {t('request.sendLink')}
            </button>
            <p role="status" className="text-center text-xs text-muted-foreground">
              {sent === 'copied' && t('request.linkCopied')}
              {sent === 'failed' && <bdi className="select-all">{uploadUrl}</bdi>}
            </p>
            {uploadButton}
          </>
        )}
        <div className="flex flex-wrap justify-center gap-x-2">
          <button type="button" onClick={onShowSteps} className={TEXT_CLASS}>
            {t('request.showSteps')}
          </button>
          {isReturned ? (
            <button type="button" onClick={onHide} className={TEXT_CLASS}>
              {t('request.hide')}
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                openCalendarReminder(t('request.reminderTitle'), t('request.reminderDetails'))
              }
              className={TEXT_CLASS}
            >
              {t('request.remind')}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
